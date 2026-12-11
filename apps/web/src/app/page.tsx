import { cookies } from "next/headers";
import { Landing } from "@/components/Landing";
import { Workspace } from "@/components/Workspace";

/**
 * Signed-out visitors get the public home page (server-rendered, so search engines can read it);
 * anyone with a session cookie gets the app. An expired cookie still lands in the app, which
 * notices the 401 and sends them to /login.
 */
export default async function Page() {
  const signedIn = (await cookies()).has("dc_session");
  return signedIn ? <Workspace /> : <Landing />;
}
