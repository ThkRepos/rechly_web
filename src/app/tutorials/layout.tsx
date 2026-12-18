import Navbar from "@/components/landing/Navbar";
import Footer from "@/components/landing/Footer";
import s from "@/components/tutorials/tutorials.module.css";

export default function TutorialsLayout({ children }: { children: React.ReactNode }) {
    return <div className={s.root} lang="de">
        <a className={s.skip} href="#tutorials-inhalt">Zum Inhalt springen</a>
        <Navbar />
        <main id="tutorials-inhalt" className={s.container}>{children}</main>
        <Footer />
    </div>;
}
