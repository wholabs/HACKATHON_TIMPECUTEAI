"use client";

import { useEffect, useState } from "react";
import { AgencyApp } from "./components/kentong/agency-feature-screen";
import { AuthScreen } from "./components/kentong/auth-screen";
import { HomeScreen } from "./components/kentong/home-screen";
import { SplashScreen } from "./components/kentong/splash-screen";

type Screen = "splash" | "auth" | "home";

type AuthUser = {
  id: string;
  email: string;
  name: string;
  role: "CITIZEN" | "AGENCY";
  districtCode?: string | null;
};

export default function KentongApp() {
  const [screen, setScreen] = useState<Screen>("splash");
  const [user, setUser] = useState<AuthUser>();
  const [authInitialMode, setAuthInitialMode] = useState<
    "login" | "register"
  >("login");
  const [restoringSession, setRestoringSession] = useState(true);

  useEffect(() => {
    let active = true;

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
        if (active) setRestoringSession(false);
      });

    return () => {
      active = false;
    };
  }, []);

  if (restoringSession) {
    return (
      <main className="kentong-phone flex items-center justify-center bg-white">
        <p className="text-sm font-semibold text-[#627188]">Memuat KENTONG...</p>
      </main>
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
