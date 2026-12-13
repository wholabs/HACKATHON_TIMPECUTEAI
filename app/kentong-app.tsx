"use client";

import { useCallback, useEffect, useState } from "react";
import { AgencyApp } from "./components/kentong/agency-feature-screen";
import { AuthScreen } from "./components/kentong/auth-screen";
import { HomeScreen } from "./components/kentong/home-screen";
import { SplashScreen } from "./components/kentong/splash-screen";
import { StartupLoadingScreen } from "./components/kentong/startup-loading-screen";

type Screen = "splash" | "auth" | "home";

type AuthUser = {
  id: string;
  email: string;
  name: string;
  role: "CITIZEN" | "AGENCY";
  districtCode?: string | null;
};

const STARTUP_LOADING_DURATION_MS = 7_000;

export default function KentongApp() {
  const [screen, setScreen] = useState<Screen>("splash");
  const [user, setUser] = useState<AuthUser>();
  const [authInitialMode, setAuthInitialMode] = useState<
    "login" | "register"
  >("login");
  const [sessionRestored, setSessionRestored] = useState(false);
  const [minimumLoadingElapsed, setMinimumLoadingElapsed] = useState(false);
  const [startupAnimationComplete, setStartupAnimationComplete] =
    useState(false);
  const restoringSession =
    !sessionRestored || !minimumLoadingElapsed || !startupAnimationComplete;
  const handleStartupAnimationComplete = useCallback(() => {
    setStartupAnimationComplete(true);
  }, []);

  useEffect(() => {
    let active = true;

    const minimumDurationTimer = window.setTimeout(() => {
      if (active) setMinimumLoadingElapsed(true);
    }, STARTUP_LOADING_DURATION_MS);

    fetch("/api/v1/auth/me")
      .then(async (response) => {
        if (!response.ok) return undefined;
        const body = (await response.json()) as { user?: AuthUser };
        return body.user;
      })
      .then((authenticatedUser) => {
        if (!active) return;
        if (authenticatedUser) {
          setUser(authenticatedUser);
          setScreen("home");
        }
      })
      .finally(() => {
        if (active) setSessionRestored(true);
      });

    return () => {
      active = false;
      window.clearTimeout(minimumDurationTimer);
    };
  }, []);

  if (restoringSession) {
    return (
      <StartupLoadingScreen
        onAnimationComplete={handleStartupAnimationComplete}
      />
    );
  }

  if (screen === "auth") {
    return (
      <AuthScreen
        initialMode={authInitialMode}
        onBack={() => setScreen("splash")}
        onSubmit={(authenticatedUser) => {
          setUser(authenticatedUser);
          setScreen("home");
        }}
      />
    );
  }

  if (screen === "home") {
    if (user?.role === "AGENCY") {
      return (
        <AgencyApp
          name={user.name}
          onLogout={() => {
            setUser(undefined);
            setScreen("splash");
          }}
        />
      );
    }
    return (
      <HomeScreen
        name={user?.name ?? "Warga"}
        districtCode={user?.districtCode}
        onLogout={() => {
          setUser(undefined);
          setScreen("splash");
        }}
      />
    );
  }

  return (
    <SplashScreen
      onContinue={(mode = "login") => {
        setAuthInitialMode(mode);
        setScreen("auth");
      }}
    />
  );
}
