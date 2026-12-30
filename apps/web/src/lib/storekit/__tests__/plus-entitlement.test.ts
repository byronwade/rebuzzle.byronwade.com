const mockVerifyTransaction = jest.fn();
const mockVerifyNotification = jest.fn();
const mockVerifierConstructor = jest.fn();
const mockIsTransactionRevoked = jest.fn();
const mockBindAccountEntitlement = jest.fn();
const mockFindAccountEntitlement = jest.fn();
const mockGetAuthenticatedUser = jest.fn();
const mockFindUserById = jest.fn();

jest.mock("@apple/app-store-server-library", () => ({
  Environment: { SANDBOX: "Sandbox", PRODUCTION: "Production" },
  Type: { NON_CONSUMABLE: "Non-Consumable" },
  SignedDataVerifier: mockVerifierConstructor,
}));
jest.mock("@/lib/auth-middleware", () => ({
  getAuthenticatedUser: (...args: unknown[]) => mockGetAuthenticatedUser(...args),
}));
jest.mock("@/db", () => ({
  db: {
    storeKitOps: {
      isTransactionRevoked: mockIsTransactionRevoked,
      bindAccountEntitlement: mockBindAccountEntitlement,
      findAccountEntitlement: mockFindAccountEntitlement,
    },
    userOps: {
      findById: mockFindUserById,
    },
  },
}));

import { Environment, Type } from "@apple/app-store-server-library";
import { db } from "@/db";
import {
  decodeAppleNotification,
  decodeAppleTransaction,
  hasPlusEntitlement,
  IOS_APPLE_APP_ID,
  IOS_BUNDLE_ID,
  PLUS_PRODUCT_ID,
  STOREKIT_TRANSACTION_HEADER,
  verifyPlusTransaction,
} from "../plus-entitlement";

const validJws = "eyJhbGciOiJFUzI1NiJ9.e30.c2ln";
const transaction = {
  productId: PLUS_PRODUCT_ID,
  bundleId: IOS_BUNDLE_ID,
  transactionId: "transaction-1",
  originalTransactionId: "original-1",
  type: Type.NON_CONSUMABLE,
  environment: Environment.SANDBOX,
  purchaseDate: Date.now() - 60_000,
};

beforeEach(() => {
  jest.clearAllMocks();
  delete process.env.VERCEL_ENV;
  process.env.STOREKIT_ALLOW_SANDBOX_TRANSACTIONS = "true";
  mockIsTransactionRevoked.mockResolvedValue(false);
  mockBindAccountEntitlement.mockResolvedValue(undefined);
  mockFindAccountEntitlement.mockResolvedValue(null);
  mockGetAuthenticatedUser.mockResolvedValue(null);
  mockFindUserById.mockResolvedValue({
    id: "member-1",
    email: "member@example.com",
    isGuest: false,
  });
  mockVerifyTransaction.mockImplementation(async () => transaction);
  mockVerifyNotification.mockResolvedValue({ notificationType: "TEST" });
  mockVerifierConstructor.mockImplementation(
    (_roots, onlineChecks, environment, bundleId, appAppleId) => {
      if (environment === Environment.PRODUCTION) {
        expect(onlineChecks).toBe(true);
        expect(bundleId).toBe(IOS_BUNDLE_ID);
        expect(appAppleId).toBe(IOS_APPLE_APP_ID);
      }
      return {
        verifyAndDecodeTransaction: async (jws: string) => {
          const decoded = await mockVerifyTransaction(jws);
          return { ...decoded, environment: decoded.environment ?? environment };
        },
        verifyAndDecodeNotification: mockVerifyNotification,
      };
    }
  );
});

it("verifies the signed transaction for the configured Plus non-consumable", async () => {
  await expect(verifyPlusTransaction(validJws)).resolves.toMatchObject(transaction);
  expect(mockVerifyTransaction).toHaveBeenCalledWith(validJws);
  expect(db.storeKitOps.isTransactionRevoked).toHaveBeenCalledWith("transaction-1");
});

it("rejects sandbox entitlements in production even when sandbox is enabled elsewhere", async () => {
  process.env.VERCEL_ENV = "production";

  await expect(verifyPlusTransaction(validJws)).resolves.toBeNull();
  expect(db.storeKitOps.isTransactionRevoked).not.toHaveBeenCalled();
});

it("keeps the production sandbox guard on Workers without Vercel environment metadata", async () => {
  const previousNodeEnv = process.env.NODE_ENV;
  const previousAppEnv = process.env.REBUZZLE_ENV;
  delete process.env.REBUZZLE_ENV;
  process.env.NODE_ENV = "production";
  try {
    await expect(verifyPlusTransaction(validJws)).resolves.toBeNull();
    expect(db.storeKitOps.isTransactionRevoked).not.toHaveBeenCalled();
  } finally {
    process.env.NODE_ENV = previousNodeEnv;
    if (previousAppEnv === undefined) delete process.env.REBUZZLE_ENV;
    else process.env.REBUZZLE_ENV = previousAppEnv;
  }
});

it("requires an explicit setting before accepting sandbox entitlements outside production", async () => {
  delete process.env.STOREKIT_ALLOW_SANDBOX_TRANSACTIONS;

  await expect(verifyPlusTransaction(validJws)).resolves.toBeNull();
  expect(db.storeKitOps.isTransactionRevoked).not.toHaveBeenCalled();
});

it("falls back to Apple’s production verifier with the App Store app ID", async () => {
  mockVerifyTransaction.mockRejectedValueOnce(new Error("Not a sandbox transaction"));
  mockVerifyTransaction.mockResolvedValueOnce({
    ...transaction,
    environment: Environment.PRODUCTION,
  });

  await expect(decodeAppleTransaction(validJws)).resolves.toMatchObject({
    environment: Environment.PRODUCTION,
  });
  expect(mockVerifierConstructor).toHaveBeenCalledWith(
    expect.any(Array),
    true,
    Environment.PRODUCTION,
    IOS_BUNDLE_ID,
    IOS_APPLE_APP_ID
  );
});

it("rejects StoreKit local testing and any other non-sandbox environment", async () => {
  mockVerifyTransaction.mockResolvedValueOnce({ ...transaction, environment: "Xcode" });
  mockVerifyTransaction.mockResolvedValueOnce({ ...transaction, environment: "Xcode" });

  await expect(verifyPlusTransaction(validJws)).resolves.toBeNull();
});

it("rejects missing, malformed, unrelated, upgraded, and revoked transaction proofs", async () => {
  await expect(verifyPlusTransaction(null)).resolves.toBeNull();
  await expect(verifyPlusTransaction("not-a-jws")).resolves.toBeNull();

  mockVerifyTransaction.mockResolvedValueOnce({ ...transaction, productId: "other.product" });
  await expect(verifyPlusTransaction(validJws)).resolves.toBeNull();

  mockVerifyTransaction.mockResolvedValueOnce({
    ...transaction,
    bundleId: "com.attacker.other-app",
  });
  await expect(verifyPlusTransaction(validJws)).resolves.toBeNull();

  mockVerifyTransaction.mockResolvedValueOnce({ ...transaction, isUpgraded: true });
  await expect(verifyPlusTransaction(validJws)).resolves.toBeNull();

  mockVerifyTransaction.mockResolvedValueOnce({ ...transaction, revocationDate: Date.now() });
  await expect(verifyPlusTransaction(validJws)).resolves.toBeNull();

  mockIsTransactionRevoked.mockResolvedValueOnce(true);
  await expect(verifyPlusTransaction(validJws)).resolves.toBeNull();
});

it("fails closed when neither Apple environment verifies the signature or revocation lookup", async () => {
  mockVerifyTransaction.mockRejectedValue(new Error("Invalid Apple signature"));
  await expect(verifyPlusTransaction(validJws)).resolves.toBeNull();
  expect(mockVerifyTransaction).toHaveBeenCalledTimes(2);

  mockVerifyTransaction.mockImplementation(async () => transaction);
  mockIsTransactionRevoked.mockRejectedValueOnce(new Error("Database unavailable"));
  jest.spyOn(console, "error").mockImplementation(() => {});
  await expect(verifyPlusTransaction(validJws)).resolves.toBeNull();
});

it("requires a verified Apple transaction in the request header or an active linked account", async () => {
  await expect(
    hasPlusEntitlement(new Request("https://rebuzzle.test/api/puzzles/archive"))
  ).resolves.toBe(false);
  const request = new Request("https://rebuzzle.test/api/puzzles/archive", {
    headers: { [STOREKIT_TRANSACTION_HEADER]: validJws },
  });
  await expect(hasPlusEntitlement(request)).resolves.toBe(true);
});

it("binds verified iOS Plus transactions to non-guest accounts and honors them on Web until revoked", async () => {
  mockGetAuthenticatedUser.mockResolvedValue({
    userId: "member-1",
    username: "alice",
    email: "member@example.com",
    isGuestToken: false,
  });

  const iosRequest = new Request("https://rebuzzle.test/api/user/plus", {
    headers: { [STOREKIT_TRANSACTION_HEADER]: validJws },
  });
  await expect(hasPlusEntitlement(iosRequest)).resolves.toBe(true);
  expect(mockBindAccountEntitlement).toHaveBeenCalledWith({
    userId: "member-1",
    transactionId: "transaction-1",
    originalTransactionId: "original-1",
    productId: PLUS_PRODUCT_ID,
    environment: Environment.SANDBOX,
  });

  // Web session without StoreKit header succeeds while bound transaction is not revoked.
  mockFindAccountEntitlement.mockResolvedValue({
    userId: "member-1",
    transactionId: "transaction-1",
    originalTransactionId: "original-1",
    productId: PLUS_PRODUCT_ID,
    environment: Environment.SANDBOX,
  });
  const webRequest = new Request("https://rebuzzle.test/api/puzzles/archive");
  await expect(hasPlusEntitlement(webRequest)).resolves.toBe(true);

  // If Apple revokes the transaction via webhook, Web access immediately drops.
  mockIsTransactionRevoked.mockResolvedValueOnce(true);
  await expect(hasPlusEntitlement(webRequest)).resolves.toBe(false);

  // Guest accounts cannot claim account-linked Web Plus.
  mockGetAuthenticatedUser.mockResolvedValueOnce({
    userId: "guest-1",
    username: "guest",
    email: "guest-1@guest.rebuzzle.local",
    isGuestToken: true,
  });
  await expect(hasPlusEntitlement(webRequest)).resolves.toBe(false);
});

it("blocks a second member account from hijacking an already-bound originalTransactionId and checks originalTransactionId revocation", async () => {
  mockGetAuthenticatedUser.mockResolvedValue({
    userId: "member-2",
    username: "bob",
    email: "bob@example.com",
    isGuestToken: false,
  });
  mockBindAccountEntitlement.mockResolvedValueOnce(false);
  mockFindAccountEntitlement.mockResolvedValueOnce(null);

  const hijackAttempt = new Request("https://rebuzzle.test/api/user/plus", {
    headers: { [STOREKIT_TRANSACTION_HEADER]: validJws },
  });
  await expect(hasPlusEntitlement(hijackAttempt)).resolves.toBe(false);

  // Revocation recorded on originalTransactionId rejects a restored JWS carrying a distinct transactionId
  mockIsTransactionRevoked.mockImplementation(async (id: string) => id === "original-1");
  await expect(verifyPlusTransaction(validJws)).resolves.toBeNull();
  mockIsTransactionRevoked.mockResolvedValue(false);
});

it("verifies App Store notification signatures and rejects malformed payloads", async () => {
  const notification = await decodeAppleNotification(validJws);
  expect(notification).toEqual({ notificationType: "TEST" });
  expect(mockVerifyNotification).toHaveBeenCalledWith(validJws);
  await expect(decodeAppleNotification("bad")).resolves.toBeNull();
  await expect(decodeAppleTransaction("bad")).resolves.toBeNull();
});
