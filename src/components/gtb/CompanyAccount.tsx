"use client";

import { createContext, useContext } from "react";

const CompanyAccount = createContext(false);

/** Tells the pages below whether the account belongs to a company that signs in with the GTB phone. Only the server knows it. */
export function CompanyAccountProvider({ value, children }: Readonly<{ value: boolean; children: React.ReactNode }>) {
    return <CompanyAccount.Provider value={value}>{children}</CompanyAccount.Provider>;
}

export const useCompanyAccount = () => useContext(CompanyAccount);
