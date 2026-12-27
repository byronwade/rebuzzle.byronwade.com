import { localDev } from "eve/channels/auth";
import { eveChannel } from "eve/channels/eve";
/** Optional local SDK tooling. Production puzzle generation runs in-process. */
export default eveChannel({ auth: [localDev()] });
