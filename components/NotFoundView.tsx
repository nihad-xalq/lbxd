import Link from "next/link";
import { Signature } from "@/components/Signature";

export function NotFoundView({
  eyebrow = "Wrong marquee",
  title = "This screen is dark.",
  text = "Nothing is playing at this address. The front door is still lit.",
}: {
  eyebrow?: string;
  title?: string;
  text?: string;
}) {
  return (
    <div className="salon lost-page">
      <header className="bar">
        <Link className="brand" href="/">
          myboxdmuseum
        </Link>
      </header>

      <main className="lost flex flex-row justify-center items-center">
        <div className="lost-copy">
          <p className="eyebrow">{eyebrow}</p>
          <p className="lost-brand" aria-hidden="true">
            myboxdmuseum
          </p>
          <h1>{title}</h1>
          <p className="lede">{text}</p>
          <div className="lost-actions">
            <Link className="lost-primary" href="/">
              Back to the lights
            </Link>
          </div>
        </div>

        <div className="lost-rail" aria-hidden="true">
          <img src="/not-found.gif" width={800} height={500} className="w-full h-full object-cover rounded-2xl" />
        </div>
      </main>

      <footer className="colophon">
        <Signature />
      </footer>
    </div>
  );
}
