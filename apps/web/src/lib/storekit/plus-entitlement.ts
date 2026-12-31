import {
  Environment,
  type JWSTransactionDecodedPayload,
  type ResponseBodyV2DecodedPayload,
  SignedDataVerifier,
  Type,
} from "@apple/app-store-server-library";
import { db } from "@/db";
import { getAuthenticatedUser } from "@/lib/auth-middleware";
import { APPLE_ROOT_CERTIFICATES } from "./apple-root-certificates";

export const STOREKIT_TRANSACTION_HEADER = "X-Rebuzzle-StoreKit-Transaction";
export const PLUS_PRODUCT_ID = "com.byronwade.rebuzzle.plus";
export const IOS_BUNDLE_ID = "com.byronwade.rebuzzle";
export const IOS_APPLE_APP_ID = 6827099582;

const MAX_JWS_LENGTH = 16_384;
const JWS_PATTERN = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

const environments = [Environment.SANDBOX, Environment.PRODUCTION] as const;
const verifiers = new Map<Environment, SignedDataVerifier>();

function verifier(environment: Environment): SignedDataVerifier {
  const cached = verifiers.get(environment);
  if (cached) return cached;

  const instance = new SignedDataVerifier(
    APPLE_ROOT_CERTIFICATES,
    true,
    environment,
    IOS_BUNDLE_ID,
    environment === Environment.PRODUCTION ? IOS_APPLE_APP_ID : undefined
  );
  verifiers.set(environment, instance);
  return instance;
}

function isValidJWS(value: unknown): value is string {
  return typeof value === "string" && value.length <= MAX_JWS_LENGTH && JWS_PATTERN.test(value);
}

function isAllowedEntitlementEnvironment(environment: string | undefined): boolean {
  if (environment === Environment.PRODUCTION) return true;
  const deploymentEnvironment =
    process.env.REBUZZLE_ENV || process.env.VERCEL_ENV || process.env.NODE_ENV;
  return (
    environment === Environment.SANDBOX &&
    deploymentEnvironment !== "production" &&
    process.env.STOREKIT_ALLOW_SANDBOX_TRANSACTIONS === "true"
  );
}

export async function decodeAppleTransaction(
  signedTransaction: unknown
): Promise<JWSTransactionDecodedPayload | null> {
  if (!isValidJWS(signedTransaction)) return null;

  for (const environment of environments) {
    try {
      const transaction = await verifier(environment).verifyAndDecodeTransaction(signedTransaction);
      if (transaction.environment !== environment) continue;
      return transaction;
    } catch {
      // A transaction is signed for exactly one App Store environment.
    }
  }
  return null;
}

export async function decodeAppleNotification(
  signedPayload: unknown
): Promise<ResponseBodyV2DecodedPayload | null> {
  if (!isValidJWS(signedPayload)) return null;

  for (const environment of environments) {
    try {
      const notification = await verifier(environment).verifyAndDecodeNotification(signedPayload);
      if (notification.data?.environment && notification.data.environment !== environment) continue;
      return notification;
    } catch {
      // Try the other environment before rejecting the notification.
    }
  }
  return null;
}

export async function verifyPlusTransaction(
  signedTransaction: unknown
): Promise<JWSTransactionDecodedPayload | null> {
  const transaction = await decodeAppleTransaction(signedTransaction);
  if (
    !transaction ||
    transaction.productId !== PLUS_PRODUCT_ID ||
    transaction.bundleId !== IOS_BUNDLE_ID ||
    transaction.type !== Type.NON_CONSUMABLE ||
    !isAllowedEntitlementEnvironment(transaction.environment) ||
    typeof transaction.transactionId !== "string" ||
    typeof transaction.originalTransactionId !== "string" ||
    transaction.revocationDate != null ||
    transaction.isUpgraded === true ||
    (typeof transaction.purchaseDate === "number" &&
      transaction.purchaseDate > Date.now() + 5 * 60_000)
  ) {
    return null;
  }

  try {
    if (await db.storeKitOps.isTransactionRevoked(transaction.transactionId)) return null;
    if (
      transaction.originalTransactionId !== transaction.transactionId &&
      (await db.storeKitOps.isTransactionRevoked(transaction.originalTransactionId))
    ) {
      return null;
    }
  } catch (error) {
    console.error("Unable to confirm App Store transaction status:", error);
    return null;
  }
  return transaction;
}

async function resolveMemberUserId(request: Request, knownUserId?: string): Promise<string | null> {
  try {
    const auth = knownUserId ? null : await getAuthenticatedUser(request);
    if (!knownUserId && (!auth || auth.isGuestToken)) return null;
    const candidateId = knownUserId ?? auth?.userId;
    if (!candidateId) return null;
    if (typeof db.userOps?.findById === "function") {
      const user = await db.userOps.findById(candidateId);
      if (!user || user.isGuest || user.email?.endsWith("@guest.rebuzzle.local")) return null;
    }
    return candidateId;
  } catch {
    return null;
  }
}

export async function hasAccountPlusEntitlement(userId: string): Promise<boolean> {
  if (!userId || typeof db.storeKitOps.findAccountEntitlement !== "function") return false;
  try {
    const bound = await db.storeKitOps.findAccountEntitlement(userId);
    if (!bound || bound.productId !== PLUS_PRODUCT_ID) return false;
    if (!isAllowedEntitlementEnvironment(bound.environment)) return false;
    if (await db.storeKitOps.isTransactionRevoked(bound.transactionId)) return false;
    if (
      bound.originalTransactionId !== bound.transactionId &&
      (await db.storeKitOps.isTransactionRevoked(bound.originalTransactionId))
    ) {
      return false;
    }
    return true;
  } catch (error) {
    console.error("Unable to read account Plus entitlement:", error);
    return false;
  }
}

export async function resolvePlusStatus(
  request: Request,
  userId?: string
): Promise<{
  hasPlus: boolean;
  linkedAccount: boolean;
}> {
  const rawHeader = request.headers.get(STOREKIT_TRANSACTION_HEADER);
  if (rawHeader !== null) {
    const transaction = await verifyPlusTransaction(rawHeader);
    if (!transaction) return { hasPlus: false, linkedAccount: false };
    const memberUserId = await resolveMemberUserId(request, userId);
    if (
      memberUserId &&
      typeof transaction.transactionId === "string" &&
      typeof transaction.originalTransactionId === "string" &&
      typeof transaction.environment === "string" &&
      typeof db.storeKitOps.bindAccountEntitlement === "function"
    ) {
      try {
        const bound = await db.storeKitOps.bindAccountEntitlement({
          userId: memberUserId,
          transactionId: transaction.transactionId,
          originalTransactionId: transaction.originalTransactionId,
          productId: PLUS_PRODUCT_ID,
          environment: transaction.environment,
        });
        if (bound === false) {
          const ownActive = await hasAccountPlusEntitlement(memberUserId);
          return { hasPlus: ownActive, linkedAccount: ownActive };
        }
        return { hasPlus: true, linkedAccount: true };
      } catch (error) {
        console.error("Unable to persist account Plus entitlement:", error);
        const ownActive = await hasAccountPlusEntitlement(memberUserId);
        return { hasPlus: ownActive, linkedAccount: ownActive };
      }
    }
    return { hasPlus: true, linkedAccount: false };
  }

  const memberUserId = await resolveMemberUserId(request, userId);
  if (!memberUserId) return { hasPlus: false, linkedAccount: false };
  const active = await hasAccountPlusEntitlement(memberUserId);
  return { hasPlus: active, linkedAccount: active };
}

export async function hasPlusEntitlement(request: Request, userId?: string): Promise<boolean> {
  const status = await resolvePlusStatus(request, userId);
  return status.hasPlus;
}
