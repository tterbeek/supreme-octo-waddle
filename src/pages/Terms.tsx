import { SocialTermsRules } from "../components/social/SocialTerms";
import HeaderLogo from "../components/HeaderLogo";
import PublicTopNav from "../components/PublicTopNav";

export default function Terms() {
  return (
    <div className="min-h-screen bg-movenotes-bg py-10 px-4 relative">
      <PublicTopNav />
      <div className="flex justify-center mb-6">
        <HeaderLogo />
      </div>
      <div className="max-w-3xl mx-auto bg-movenotes-surface text-movenotes-text rounded-2xl shadow-sm p-8 leading-relaxed">
        <h1 className="text-3xl font-semibold mb-3 text-center text-movenotes-primary">
          Terms of Service
        </h1>
        <p className="text-sm text-movenotes-muted mb-8 text-center">
          Last updated: 5 December 2026
        </p>

        <p className="mb-6 leading-relaxed">
          Welcome to <strong>MoveNotes</strong> ("we", "our", "us"), a personal and
          mindful movement journal. By creating an account or using MoveNotes,
          you agree to these Terms of Service. Please read them carefully.
        </p>

        <h2 className="text-xl font-semibold text-movenotes-primary mt-8 mb-2">
          1. Using MoveNotes
        </h2>
        <p className="mb-4 leading-relaxed">
          MoveNotes helps you log and reflect on your daily movement, including
          runs, walks, rides, hikes, yoga, strength training, or any other
          activity you choose to record. You agree to use the app for
          <strong> personal, non-commercial purposes</strong>.
        </p>
        <p className="mb-4 leading-relaxed">
          MoveNotes does not provide medical or fitness advice. If you have
          health concerns, consult a qualified professional before starting or
          changing your exercise routine.
        </p>

        <h2 className="text-xl font-semibold text-movenotes-primary mt-8 mb-2">
          2. Account Registration
        </h2>
        <p className="mb-4 leading-relaxed">
          To use MoveNotes, you must provide a valid email address. We use a
          <strong> passwordless email login</strong> method, which sends a
          one-time code to your email for authentication.
        </p>
        <p className="mb-4 leading-relaxed">
          If you choose to opt in to our newsletter, we may send occasional
          updates or movement inspiration. This is optional and can be changed
          at any time in your settings.
        </p>

        <h2 className="text-xl font-semibold text-movenotes-primary mt-8 mb-2">
          3. User Conduct
        </h2>
        <p className="mb-2 leading-relaxed">
          You agree not to use MoveNotes to:
        </p>
        <ul className="list-disc list-inside space-y-1 ml-4 text-movenotes-text">
          <li>Upload content that is harmful, illegal, or offensive</li>
          <li>Interfere with the security or functionality of the service</li>
          <li>Attempt to access accounts that are not your own</li>
          <li>Reverse-engineer or disrupt the platform</li>
        </ul>

        <section id="social-terms" className="mt-6">
          <h3 className="mb-2 text-lg font-semibold">Circle &amp; Communities Social Terms</h3>
          <SocialTermsRules />
        </section>

        <h2 className="text-xl font-semibold text-movenotes-primary mt-8 mb-2">
          4. Privacy and Data
        </h2>
        <p className="mb-4 leading-relaxed">
          MoveNotes is designed to collect as little personal information as
          possible. We store your email, activity entries (including optional
          notes and photos), and your preferences.
        </p>
        <p className="mb-4 leading-relaxed">
          For full details on how your information is handled, please read our{" "}
          <a
            href="/privacy"
            className="text-movenotes-accent underline hover:opacity-80"
          >
            Privacy Policy
          </a>
          .
        </p>

        <h2 className="text-xl font-semibold text-movenotes-primary mt-8 mb-2">
          5. Third-Party Integrations
        </h2>
        <p className="mb-4 leading-relaxed">
          MoveNotes may integrate with third-party services such as Strava.
        </p>
        <p className="mb-4 leading-relaxed">
          By connecting a third-party account, users authorize MoveNotes to
          access limited information from that service in accordance with the
          permissions granted.
        </p>
        <p className="mb-4 leading-relaxed">
          MoveNotes is not affiliated with, endorsed by, or sponsored by Strava.
        </p>
        <p className="mb-4 leading-relaxed">
          Use of Strava services remains subject to Strava's own terms and
          policies.
        </p>

        <h2 className="text-xl font-semibold text-movenotes-primary mt-8 mb-2">
          6. Intellectual Property
        </h2>
        <p className="mb-4 leading-relaxed">
          MoveNotes is open-source software. You retain full ownership of the
          content you create in the app, including your notes and photos. The
          MoveNotes name, logo, design, and branding remain our property.
        </p>

        <h2 className="text-xl font-semibold text-movenotes-primary mt-8 mb-2">
          7. Disclaimer of Warranties
        </h2>
        <p className="mb-4 leading-relaxed">
          MoveNotes is provided "as is," without warranties of any kind. While
          we strive to keep the service stable, secure, and available, we cannot
          guarantee uninterrupted access or that all data will be preserved
          without error.
        </p>

        <h2 className="text-xl font-semibold text-movenotes-primary mt-8 mb-2">
          8. Limitation of Liability
        </h2>
        <p className="mb-4 leading-relaxed">
          To the extent permitted by law, MoveNotes and its contributors are not
          liable for any indirect, incidental, or consequential damages,
          including loss of data, loss of profits, or personal injury resulting
          from your use of the app.
        </p>

        <h2 className="text-xl font-semibold text-movenotes-primary mt-8 mb-2">
          9. Account Deletion
        </h2>
        <p className="mb-4 leading-relaxed">
          You may request permanent deletion in the app’s Account settings or on the
          public <a href="/delete-account" className="underline">account deletion page</a>.
          The Privacy Policy explains what is deleted and which records can remain temporarily.
        </p>

        <h2 className="text-xl font-semibold text-movenotes-primary mt-8 mb-2">
          10. Changes to These Terms
        </h2>
        <p className="mb-4 leading-relaxed">
          We may update these Terms as MoveNotes evolves. The most recent
          version will always be available at{" "}
          <a
            href="/terms"
            className="text-movenotes-accent underline hover:opacity-80"
          >
            movenotes.app/terms
          </a>
          .
        </p>

        <h2 className="text-xl font-semibold text-movenotes-primary mt-8 mb-2">
          11. Contact
        </h2>
        <p className="leading-relaxed">
          Questions about these Terms? Contact us at{" "}
          <a
            href="mailto:info@movenotes.app"
            className="text-movenotes-accent underline hover:opacity-80"
          >
            info@movenotes.app
          </a>
          .
        </p>

        <p className="mt-8 text-sm text-movenotes-muted">
          Strava is a registered trademark of Strava, Inc. MoveNotes is not
          affiliated with or endorsed by Strava.
        </p>
      </div>
    </div>
  );
}
