import HeaderLogo from "../components/HeaderLogo";
import PublicTopNav from "../components/PublicTopNav";

export default function Privacy() {
  return (
    <div className="min-h-screen bg-movenotes-bg py-10 px-4 text-movenotes-text relative">
      <PublicTopNav />
      <div className="flex justify-center mb-6">
        <HeaderLogo />
      </div>
      <div className="max-w-3xl mx-auto bg-movenotes-surface shadow-sm rounded-2xl p-8">
        <h1 className="text-3xl font-semibold mb-3 text-center text-movenotes-primary">
          Privacy Policy
        </h1>
        <p className="text-sm text-movenotes-muted mb-8 text-center">
          Last updated: 5 December 2026
        </p>

        <p className="mb-6 leading-relaxed">
          <strong>MoveNotes</strong> ("we", "our", "us") is a personal,
          privacy-first movement journal. We collect only the minimum amount of
          data needed to make the app work.
        </p>

        <h2 className="text-xl font-semibold text-movenotes-primary mt-8 mb-2">
          1. Information We Store
        </h2>

        <p className="mb-4 leading-relaxed">
          MoveNotes stores the following information to provide the service:
        </p>

        <p className="mb-2 leading-relaxed">
          <strong>Account information</strong>
        </p>
        <ul className="list-disc list-inside space-y-1 ml-4 mb-4">
          <li>Email address</li>
          <li>Authentication identifiers</li>
        </ul>

        <p className="mb-2 leading-relaxed">
          <strong>Activity information</strong>
        </p>
        <ul className="list-disc list-inside space-y-1 ml-4 mb-4">
          <li>Activity name</li>
          <li>Activity type</li>
          <li>Start date and time</li>
          <li>Distance</li>
          <li>Duration</li>
          <li>A simplified route from connected activities, when available</li>
        </ul>

        <p className="mb-2 leading-relaxed">
          <strong>User-generated reflections</strong>
        </p>
        <ul className="list-disc list-inside space-y-1 ml-4 mb-4">
          <li>Perceived effort</li>
          <li>Feeling rating</li>
          <li>Written notes</li>
          <li>Optional photos you upload</li>
        </ul>

        <p className="mb-4 leading-relaxed">
          We also store app preferences and settings required to provide the service.
          If you choose to opt in to our newsletter, we also store your newsletter
          preference.
        </p>

        <p className="mb-4 leading-relaxed">
          Basic technical information (such as IP address or browser type) may be
          processed temporarily to keep the service secure.
        </p>

        <h2 className="text-xl font-semibold text-movenotes-primary mt-8 mb-2">
          2. Why We Collect Your Data
        </h2>

        <p className="mb-2">We process your information to:</p>

        <ul className="list-disc list-inside space-y-1 ml-4">
          <li>Create and maintain your account</li>
          <li>Authenticate you using passwordless email codes</li>
          <li>Allow you to save and retrieve your activity history</li>
          <li>Store notes and photos you choose to add</li>
          <li>Provide optional email updates if you opted in</li>
        </ul>

        <p className="mt-2 mb-4 leading-relaxed">
          We never sell your data or share it with advertisers. Your information
          is not used for profiling or targeted advertising. If you choose to use
          Circle or Communities, the fields and photos you approve are shown to
          the audiences selected in your sharing settings.
        </p>

        <h2 className="text-xl font-semibold text-movenotes-primary mt-8 mb-2">
          3. Connected activity services
        </h2>

        <p className="mb-4 leading-relaxed">
          Connecting an activity service is optional. Strava can notify MoveNotes
          when a new activity is available. If you disconnect Strava or remove a
          workout there, its imported workout data is removed; your own MoveNotes
          notes, feelings and uploaded photos are retained privately.
        </p>

        <p className="mb-2 leading-relaxed">
          When you connect a supported activity service, such as Polar or Strava, MoveNotes
          may import the following information:
        </p>
        <ul className="list-disc list-inside space-y-1 ml-4 mb-4">
          <li>Activity name</li>
          <li>Activity type</li>
          <li>Start date and time</li>
          <li>Duration</li>
          <li>A simplified route from connected activities, when available</li>
          <li>Distance</li>
        </ul>

        <p className="mb-4 leading-relaxed">
          This information is used to create activity entries and display their
          routes in your MoveNotes journal.
        </p>

        <p className="mb-4 leading-relaxed">
          The Android app can record a GPS route when you choose “With GPS” for a
          live recording, grant location permission, and start recording. GPS is
          optional: you can choose “Without GPS” to save duration only. During a
          recording, accepted location points are stored on your device. When you
          save the activity, its route and calculated distance are saved with the
          activity in MoveNotes. The PWA does not provide this live GPS recorder.
        </p>

        <p className="mb-4 leading-relaxed">
          If you connect Polar or Strava, MoveNotes may also import a route supplied
          by that service when one is available. If you add a photo on Android and
          the photo contains location metadata, MoveNotes may use that location to
          show a place label with the photo. You can use MoveNotes without live GPS,
          a connected activity service, or photo location data.
        </p>

        <p className="mb-4 leading-relaxed">
          Route coordinates are sent to Mapbox to display activity maps. Coordinates
          may also be sent to Google Maps Platform to look up a town or nearby place
          name. These services receive the coordinates needed for their map or
          location lookup. Mapbox maps may include a route when you share an
          activity map. Start and finish areas are hidden by default in shared
          maps. Including maps with activities shared to Circle or Communities is
          controlled by your map-sharing consent; you can change this in the app’s
          social settings. Other activity fields and photos follow their separate
          sharing choices. You can also export a map image through your device’s
          share menu.
        </p>

        <p className="mb-4 leading-relaxed">
          If you turn on Activity weather, MoveNotes sends OpenWeather the
          recorded activity start location rounded to two decimal places and
          the UTC hour of the start. The request contains no route, notes,
          photos, equipment or account identifiers. The estimate is stored
          privately with the activity. Weather is not included in Circle or
          Community shares. You can turn weather off and remove the saved
          estimates in Settings under Activity preferences.
        </p>

        <p className="mb-4 leading-relaxed">
          MoveNotes does not sell, rent, or redistribute Strava data.
        </p>

        <p className="mb-4 leading-relaxed">
          You may disconnect an activity service at any time in the application
          settings. MoveNotes will then stop importing new activities from that
          service.
        </p>

        <h2 className="text-xl font-semibold text-movenotes-primary mt-8 mb-2">
          4. Sensitive Data
        </h2>

        <p className="mb-4 leading-relaxed">
          MoveNotes does not intentionally collect sensitive personal data such as
          biometric identifiers, financial data, or medical records.
        </p>

        <p className="mb-4 leading-relaxed">
          Reflections entered by users may contain personal information voluntarily
          provided by the user.
        </p>

        <h2 className="text-xl font-semibold text-movenotes-primary mt-8 mb-2">
          5. Data Storage and Security
        </h2>

        <p className="mb-4 leading-relaxed">
          Your data is stored securely using <strong>Supabase</strong>, which provides
          encrypted storage, authentication, and database services.
        </p>

        <ul className="list-disc list-inside space-y-1 ml-4">
          <li>All data in transit is encrypted (HTTPS/TLS)</li>
          <li>Your photos are stored privately in Supabase Storage</li>
          <li>Private Journal entries and media are accessible only through your account. Shared fields and photos are available to the audiences you choose.</li>
        </ul>

        <h2 className="text-xl font-semibold text-movenotes-primary mt-8 mb-2">
          6. Data Retention and Deletion
        </h2>

        <p className="mb-4 leading-relaxed">
          Use <a className="underline" href="/delete-account">Delete your MoveNotes account</a> on the web or choose
          Delete account in the app’s Account settings. Verify with a one-time email code or contact support for a
          verified request if you no longer have inbox access.
        </p>
        <p className="mb-4 leading-relaxed">
          Deletion removes your live account, private Journal data and media, linked integration data, and your shared
          activities, comments and reactions. Communities with other members may continue under new ownership. Copies
          previously shared externally remain with their recipients or services.
        </p>
        <p className="mb-4 leading-relaxed">
          MoveNotes currently uses Supabase Free, which does not include automatic database backups or point-in-time
          recovery. Operational logs follow the hosting retention period shown on the deletion page. A minimal deletion
          receipt containing your account ID, request status and provider cleanup status is retained for seven days so
          you can confirm completion and the app can clear local data. Service providers apply their own retention
          policies to the limited data they process.
        </p>

        <h2 className="text-xl font-semibold text-movenotes-primary mt-8 mb-2">
          7. Your Rights
        </h2>

        <p className="mb-2">You have the right to:</p>

        <ul className="list-disc list-inside space-y-1 ml-4">
          <li>Access and export your stored activity data</li>
          <li>Delete your account at any time</li>
          <li>Request complete removal of your data from our servers</li>
          <li>Withdraw newsletter consent at any time</li>
        </ul>

        <p className="mt-2 mb-4 leading-relaxed">
          To exercise these rights, contact us at{" "}
          <a
            href="mailto:privacy@movenotes.app"
            className="text-movenotes-accent underline hover:opacity-80"
          >
            privacy@movenotes.app
          </a>
          .
        </p>

        <h2 className="text-xl font-semibold text-movenotes-primary mt-8 mb-2">
          8. Cookies and Analytics
        </h2>

        <p className="mb-4 leading-relaxed">
          MoveNotes does not use advertising or tracking cookies. We use only a
          minimal session cookie that keeps you logged in securely. We do not use
          third-party analytics tools that track personal behavior.
        </p>

        <h2 className="text-xl font-semibold text-movenotes-primary mt-8 mb-2">
          9. Third-Party Services
        </h2>

        <p className="mb-4 leading-relaxed">
          We rely on Supabase (database, authentication, storage) and a trusted
          email provider for sending login codes. These providers process data
          solely on our behalf and must comply with strong privacy and security
          standards.
        </p>

        <h2 className="text-xl font-semibold text-movenotes-primary mt-8 mb-2">
          10. Changes to This Policy
        </h2>

        <p className="mb-4 leading-relaxed">
          We may update this Privacy Policy if MoveNotes evolves. The most recent
          version will always be available at{" "}
          <a
            href="/privacy"
            className="text-movenotes-accent underline hover:opacity-80"
          >
            movenotes.app/privacy
          </a>
          .
        </p>

        <h2 className="text-xl font-semibold text-movenotes-primary mt-8 mb-2">
          11. Contact
        </h2>

        <p className="leading-relaxed">
          For privacy questions, contact us at{" "}
          <a
            href="mailto:privacy@movenotes.app"
            className="text-movenotes-accent underline hover:opacity-80"
          >
            privacy@movenotes.app
          </a>{" "}
          or{" "}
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
