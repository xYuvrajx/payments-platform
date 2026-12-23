import type { Metadata, Viewport } from "next";
import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import AskAssistant from "@/components/AskAssistant";
import DemoButton from "@/components/DemoButton";
import Logo from "@/components/Logo";
import { hasAssistant } from "@/lib/assistant";
import PaymentPlay from "./PaymentPlay";
import customerHome from "./images/customer-home.webp";
import customerPay from "./images/customer-pay.webp";
import shopOverview from "./images/shop-overview.webp";
import styles from "./page.module.css";

const REPO = "https://github.com/xYuvrajx/payments-platform";

export const metadata: Metadata = {
  title: { absolute: "payments-by-yuvraj · a UPI-style wallet with a double-entry ledger" },
  description: "Pay people and shops with a 4-digit PIN, and see where every rupee went. Try it with demo money, no sign-up needed.",
};

export const viewport: Viewport = {
  themeColor: "#1f4fd1",
};

// runs before the page is painted, so logged-in people never see it
const SKIP_WHEN_LOGGED_IN = `try { if (localStorage.getItem("token")) location.replace("/home") } catch {}`;

export default function LandingPage() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: SKIP_WHEN_LOGGED_IN }} />

      <div className={styles.hero}>
        <header className={styles.header}>
          <Logo onBrand />
          <nav className={styles.nav} aria-label="Site">
            <a href={REPO} target="_blank" rel="noopener" className={styles.code}>
              View the code
            </a>
            <Link href="/login" className={styles.login}>
              Log in
            </Link>
          </nav>
        </header>

        <main className={styles.intro}>
          <div className={styles.pitch}>
            <h1>Every rupee, accounted for.</h1>
            <p className={styles.lead}>
              A UPI-style wallet for paying people and shops with a PIN. Behind it, a double-entry ledger records where the money went.
            </p>
            <Actions />
            <p className={styles.small}>No sign-up needed for the demo. It&apos;s demo money, so no bank account is charged.</p>
          </div>
          <PaymentPlay />
        </main>
      </div>

      <section className={styles.sides} aria-labelledby="sides-title">
        <h2 id="sides-title">One app for the customer and the shop</h2>
        <div className={styles.panels}>
          <article className={`${styles.panel} ${styles.customer}`}>
            <div className={styles.words}>
              <h3>Pay and get paid</h3>
              <p>Send money to a UPI ID, approve a shop&apos;s request with your PIN, and check the balance after every entry in your passbook.</p>
            </div>
            <div className={styles.phones}>
              <Phone src={customerHome} alt="The customer's home screen: a balance of ₹4,436.00 and two shops waiting to be paid" className={styles.bluePhone} />
              <Phone src={customerPay} alt="Paying Blue Cup Coffee ₹320.00 by entering a PIN" />
            </div>
          </article>

          <article className={`${styles.panel} ${styles.shop}`}>
            <div className={styles.words}>
              <h3>Run a shop on it</h3>
              <p>Request a payment or share a link, refund all or part of it, and connect your own server with API keys and signed webhooks.</p>
            </div>
            <div className={styles.screen}>
              <Image src={shopOverview} alt="The shop's overview: its balance, one payment waiting, and the latest paid, refunded and declined orders" sizes="(max-width: 639px) 580px, (max-width: 959px) 90vw, 640px" />
            </div>
          </article>
        </div>
      </section>

      <section className={styles.inside} aria-labelledby="inside-title">
        <div className={styles.insideHead}>
          <h2 id="inside-title">What happens when you tap Pay</h2>
          <p>Java 25 and Spring Boot 4 on PostgreSQL, Kafka and Redis, compiled to a native binary with GraalVM.</p>
        </div>
        <ol className={styles.steps}>
          <li>
            <div className={styles.step}>
              <h3>Check the PIN</h3>
              <p>It&apos;s stored only as a bcrypt hash. Five wrong tries lock it for 15 minutes.</p>
            </div>
            <div className={`${styles.proof} ${styles.pin}`} role="img" aria-label="Four PIN digits, hidden">
              <span />
              <span />
              <span />
              <span />
            </div>
          </li>
          <li>
            <div className={styles.step}>
              <h3>Lock both wallets</h3>
              <p>Always in the same order, so payments made at the same moment can&apos;t overdraw a wallet or deadlock.</p>
            </div>
            <pre className={styles.proof}>
              <code>{"SELECT * FROM accounts\nWHERE id IN (7, 12)\nORDER BY id FOR UPDATE"}</code>
            </pre>
          </li>
          <li>
            <div className={styles.step}>
              <h3>Write the ledger</h3>
              <p>Three rows that add up to zero. The shop&apos;s message is saved with them, so neither can go missing.</p>
            </div>
            <pre className={styles.proof}>
              <code>{"customer    -320.00\nshop        +313.60\nfee           +6.40"}</code>
            </pre>
          </li>
          <li>
            <div className={styles.step}>
              <h3>Tell the shop</h3>
              <p>A signed webhook goes out through Kafka. If the shop&apos;s server is down, it&apos;s tried seven more times over nearly two days.</p>
            </div>
            <pre className={styles.proof}>
              <code>{"payment.approved\nX-Pay-Signature:\nt=1766390104,v1=9c1f…"}</code>
            </pre>
          </li>
        </ol>
      </section>

      <section className={styles.results} aria-labelledby="results-title">
        <h2 id="results-title">Built for the rush, exact to the paisa</h2>
        <dl className={styles.figures}>
          <div className={styles.capacity}>
            <dt>
              8.5 million <span>transfers a day</span>
            </dt>
            <dd>
              {/* one second of the load test: 20 by 5 dots, one for each transfer */}
              <svg viewBox="0 0 390 90" aria-hidden="true">
                <pattern id="transfers" width="20" height="20" patternUnits="userSpaceOnUse">
                  <circle cx="5" cy="5" r="5" fill="currentColor" />
                </pattern>
                <rect width="390" height="90" fill="url(#transfers)" />
              </svg>
              The pace it hit in load tests: 100 transfers every second, and every one went through.
            </dd>
          </div>
          <div>
            <dt>73 ms</dt>
            <dd>The median transfer at that pace, PIN check included.</dd>
          </div>
          <div>
            <dt>1,000 at once</dt>
            <dd>A thousand transfers hit the same two wallets in the same moment. Not a paisa goes missing.</dd>
          </div>
          <div>
            <dt>Never twice</dt>
            <dd>Lose the connection and tap Pay again. The money still moves once.</dd>
          </div>
        </dl>
      </section>

      <footer className={styles.footer}>
        <div className={styles.close}>
          <h2>See it with ₹4,436 of demo money</h2>
          <p>Your demo has a week of history and two shops waiting to be paid.</p>
          <Actions />
        </div>
        <div className={styles.credits}>
          <p>
            Built by <a href="https://yuvraj-chaudhari.vercel.app" target="_blank" rel="noopener">Yuvraj Chaudhari</a>
          </p>
          <p>
            <a href={REPO} target="_blank" rel="noopener">Code on GitHub</a>
            <a href="https://feature-flags-by-yuvraj.vercel.app" target="_blank" rel="noopener">Feature Flags, another project</a>
          </p>
        </div>
      </footer>

      {hasAssistant && (
        <AskAssistant className={styles.ask}>
          Ask<span> about this project</span>
        </AskAssistant>
      )}
    </>
  );
}

function Actions() {
  return (
    <div className={styles.actions}>
      <DemoButton className={styles.demo} />
      <Link href="/signup" className={styles.signup}>
        Create account
      </Link>
    </div>
  );
}

// the status bar keeps the app's header clear of the rounded corners
function Phone({ src, alt, className = "" }: { src: StaticImageData; alt: string; className?: string }) {
  return (
    <div className={`${styles.phone} ${className}`}>
      <div className={styles.statusBar} aria-hidden="true">
        <span>9:41</span>
        <span className={styles.camera} />
        <svg viewBox="0 0 46 12" fill="currentColor">
          <path d="M0 8h3v4H0zM5 5.5h3V12H5zM10 3h3v9h-3zM15 0h3v12h-3z" />
          <rect x="24.5" y=".5" width="18" height="11" rx="3" fill="none" stroke="currentColor" opacity=".5" />
          <rect x="26" y="2" width="13" height="8" rx="1.6" />
          <path d="M44 4c1.3.4 1.3 3.6 0 4z" opacity=".5" />
        </svg>
      </div>
      <Image src={src} alt={alt} sizes="(max-width: 639px) 48vw, 260px" />
    </div>
  );
}
