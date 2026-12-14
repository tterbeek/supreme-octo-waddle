import PlusProvider from "./plus/PlusProvider";
import DeleteAccountPage from "./pages/DeleteAccountPage";
import SocialTermsPrompt from "./components/social/SocialTerms";
import { Routes, Route } from "react-router-dom";
import FormNavigationGuard from "./components/forms/FormNavigationGuard";
import { useEffect, useState } from "react";
import { supabase } from "./supabaseClient";
import Home from "./pages/Home";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import PresetsPage from "./pages/PresetsPage";
import AddPresetPage from "./pages/AddPresetPage";
import StatsRpcPage from "./pages/StatsRpcPage";
import AnimatedLogo from "./components/AnimatedLogo";
import { motion, AnimatePresence } from "framer-motion";
import type { User } from "@supabase/supabase-js";
import Terms from "./pages/Terms";
import Privacy from "./pages/Privacy";
import Layout from "./components/Layout";
import OnboardingWizard from "./components/OnboardingWizard";
import OnboardingCarousel from "./components/OnboardingCarousel";
import SettingsPage from "./pages/SettingsPage";
import AboutPage from "./pages/AboutPage";
import SupportPage from "./pages/Support";
import ActivityPreferencesPage from "./pages/ActivityPreferencesPage";
import ManageEquipmentPage from "./pages/ManageEquipmentPage";
import ManageCirclePage from "./pages/ManageCirclePage";
import ProfileSettingsPage from "./pages/ProfileSettingsPage";
import EmailChangePage from "./pages/EmailChangePage";
import CircleInvitePage from "./pages/CircleInvitePage";
import StravaCallbackPage from "./pages/StravaCallbackPage";
import PolarCallbackPage from "./pages/PolarCallbackPage";
import ConnectionsPage from "./pages/ConnectionsPage";
import { AdminRoute } from "./components/AdminRoute";
import { AdminDashboard } from "./pages/AdminDashboard";
import IntroPage from "./pages/IntroPage";
import { UnitProvider } from "./contexts/UnitContext";
import CalendarPage from "./pages/CalendarPage";
import PhotosPage from "./pages/PhotosPage";
import CommunityJoinPage from './pages/CommunityJoinPage';
import MemoriesPage from "./pages/MemoriesPage";
import CirclePage from "./pages/CirclePage";

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [showSplash, setShowSplash] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showCarousel, setShowCarousel] = useState(
    () => !localStorage.getItem("movenotes_carousel_done")
  );
  const [showOnboarding, setShowOnboarding] = useState(
    () => !localStorage.getItem("movenotes_onboarding_done")
  );


  // 🌅 Splash logic
  useEffect(() => {
    const today = new Date().toDateString();
    const lastSeen = localStorage.getItem("lastSeenLogoDate");
    const shouldShow = lastSeen !== today;

    console.log("[Splash] Today:", today, "| Last seen:", lastSeen);
    console.log("[Splash] Should show:", shouldShow || !lastSeen);

    // Mark as seen immediately
    localStorage.setItem("lastSeenLogoDate", today);

    setShowSplash(shouldShow || !lastSeen);

    if (shouldShow || !lastSeen) {
      console.log("[Splash] → Showing splash animation now");
    } else {
      console.log("[Splash] → Skipping splash (already seen today)");
    }

    const timer = setTimeout(() => {
      console.log("[Splash] Timer ended (2.5s) → Hiding splash");
      setShowSplash(false);
    }, 2500);

    return () => {
      console.log("[Splash] Cleaning up timer");
      clearTimeout(timer);
    };
  }, []);

  // 🔐 Supabase auth
  useEffect(() => {
    console.log("[Auth] Checking user session...");
    supabase.auth.getUser().then(({ data }) => {
      setUser(data?.user ?? null);
      setAuthReady(true);
      console.log("[Auth] getUser result:", data?.user ? "User found" : "No user");
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      console.log("[Auth] onAuthStateChange event:", _e);
      setUser(session?.user ?? null);
    });

    return () => {
      console.log("[Auth] Unsubscribing auth listener");
      sub?.subscription.unsubscribe();
    };
  }, []);

  console.log(
    `[Render] showSplash=${showSplash} | authReady=${authReady} | user=${user ? user.email : "none"}`
  );

  // 🚀 Always show splash for 2.5 s before anything else
  if (showSplash) {
    console.log("[Render] Rendering splash screen");
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-movenotes-bg">
        <AnimatedLogo />
      </div>
    );
  }

  if (!authReady) {
    console.log("[Render] Waiting for auth (blank screen)");
    return <div className="bg-movenotes-bg h-screen" />;
  }

  console.log("[Render] Rendering main app routes");

  const completeOnboarding = () => {
    localStorage.setItem("movenotes_onboarding_done", "true");
    setShowOnboarding(false);
  };

  const completeCarousel = () => {
    localStorage.setItem("movenotes_carousel_done", "true");
    setShowCarousel(false);
  };

  return (
    <UnitProvider>
      <PlusProvider user={user?.id}>
        <FormNavigationGuard />
        {user && <SocialTermsPrompt key={user.id} />}
        {showCarousel && user && (
          <OnboardingCarousel
            onComplete={completeCarousel}
            onSkip={completeCarousel}
          />
        )}

        {!showCarousel && showOnboarding && user && (
          <OnboardingWizard
            onComplete={completeOnboarding}
            onSkip={completeOnboarding}
          />
        )}

        <AnimatePresence mode="wait">
          <motion.div
            key="content"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4 }}
            className="min-h-screen w-full bg-movenotes-bg text-movenotes-text"
          >
            <Routes>
              {/* 🌿 Public routes (always visible) */}
              <Route path="/terms" element={<Terms />} />
              <Route path="/privacy" element={<Privacy />} />
              <Route path="/delete-account" element={<DeleteAccountPage account={user ?? undefined} />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/support" element={<SupportPage />} />
              <Route path="/auth/email-change" element={<EmailChangePage />} />
              <Route path="/settings/strava/callback" element={<StravaCallbackPage />} />
              <Route path="/settings/polar/callback" element={<PolarCallbackPage />} />
              <Route path="/circle/invite/:token" element={<CircleInvitePage />} />
              <Route path="/community/join/:token" element={<CommunityJoinPage />} />

              {/* 🔐 Auth routes */}
              {!user ? (
                <>
                  <Route path="/" element={<IntroPage />} />
                  <Route path="/login" element={<Login />} />
                  <Route path="/signup" element={<Signup />} />
                </>
              ) : (
                <>
                  <Route
                    path="/"
                    element={
                      <Layout menuOpen={menuOpen} setMenuOpen={setMenuOpen}>
                        <Home userId={user.id} />
                      </Layout>
                    }
                  />

                  <Route
                    path="/home-legacy"
                    element={
                      <Layout menuOpen={menuOpen} setMenuOpen={setMenuOpen}>
                        <Home userId={user.id} />
                      </Layout>
                    }
                  />

                  <Route
                    path="/home-rpc"
                    element={
                      <Layout menuOpen={menuOpen} setMenuOpen={setMenuOpen}>
                        <Home userId={user.id} />
                      </Layout>
                    }
                  />

                  <Route
                    path="/memories"
                    element={
                      <Layout menuOpen={menuOpen} setMenuOpen={setMenuOpen}>
                        <MemoriesPage />
                      </Layout>
                    }
                  />
                  <Route
                    path="/calendar"
                    element={
                      <Layout menuOpen={menuOpen} setMenuOpen={setMenuOpen}>
                        <CalendarPage />
                      </Layout>
                    }
                  />

                  <Route
                    path="/photos"
                    element={
                      <Layout menuOpen={menuOpen} setMenuOpen={setMenuOpen}>
                        <PhotosPage />
                      </Layout>
                    }
                  />

                  <Route
                    path="/circle"
                    element={
                      <Layout menuOpen={menuOpen} setMenuOpen={setMenuOpen}>
                        <CirclePage />
                      </Layout>
                    }
                  />

                  <Route
                    path="/presets"
                    element={
                      <Layout menuOpen={menuOpen} setMenuOpen={setMenuOpen}>
                        <PresetsPage />
                      </Layout>
                    }
                  />

                  <Route
                    path="/presets/new"
                    element={
                      <Layout menuOpen={menuOpen} setMenuOpen={setMenuOpen}>
                        <AddPresetPage />
                      </Layout>
                    }
                  />

                  <Route
                    path="/stats"
                    element={
                      <Layout menuOpen={menuOpen} setMenuOpen={setMenuOpen}>
                        <StatsRpcPage />
                      </Layout>
                    }
                  />

                  <Route
                    path="/stats-rpc"
                    element={
                      <Layout menuOpen={menuOpen} setMenuOpen={setMenuOpen}>
                        <StatsRpcPage />
                      </Layout>
                    }
                  />

                  <Route
                    path="/settings"
                    element={
                      <Layout menuOpen={menuOpen} setMenuOpen={setMenuOpen}>
                        <SettingsPage />
                      </Layout>
                    }
                  />

                  <Route
                    path="/settings/activity-preferences"
                    element={
                      <Layout menuOpen={menuOpen} setMenuOpen={setMenuOpen}>
                        <ActivityPreferencesPage />
                      </Layout>
                    }
                  />

                  <Route
                    path="/settings/equipment"
                    element={
                      <Layout menuOpen={menuOpen} setMenuOpen={setMenuOpen}>
                        <ManageEquipmentPage />
                      </Layout>
                    }
                  />

                  <Route
                    path="/settings/profile"
                    element={
                      <Layout menuOpen={menuOpen} setMenuOpen={setMenuOpen}>
                        <ProfileSettingsPage />
                      </Layout>
                    }
                  />

                  <Route
                    path="/settings/circle"
                    element={
                      <Layout menuOpen={menuOpen} setMenuOpen={setMenuOpen}>
                        <ManageCirclePage />
                      </Layout>
                    }
                  />

                  <Route
                    path="/settings/connections"
                    element={
                      <Layout menuOpen={menuOpen} setMenuOpen={setMenuOpen}>
                        <ConnectionsPage />
                      </Layout>
                    }
                  />

                  <Route
                    path="/admin"
                    element={
                      <AdminRoute>
                        <AdminDashboard />
                      </AdminRoute>
                    }
                  />
                </>
              )}
            </Routes>
          </motion.div>
        </AnimatePresence>
      </PlusProvider>
    </UnitProvider>
  );
}
