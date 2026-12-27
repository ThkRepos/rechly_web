import { connection } from "next/server";
import { CompanyAccountProvider } from "@/components/gtb/CompanyAccount";
import { gtbSignInOnly } from "@/lib/gtb/sites";

export default async function SettingsLayout({ children }: Readonly<{ children: React.ReactNode }>) {
    // The setting belongs to the running server, not to the build.
    await connection();
    return <CompanyAccountProvider value={gtbSignInOnly()}>{children}</CompanyAccountProvider>;
}
