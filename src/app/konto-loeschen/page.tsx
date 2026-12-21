import KontoLoeschenClient from "./KontoLoeschenClient";

/**
 * Public page for deleting a Rechly account and its data. The app stores
 * (Google Play, App Store) ask for a web page where people can request
 * deletion without the app; this is it.
 */
export default function KontoLoeschenPage() {
    return <KontoLoeschenClient />;
}
