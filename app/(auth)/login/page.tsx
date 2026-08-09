import GlassBackground from "@/components/effects/GlassBackground";
import AnimatedGrid from "@/components/effects/AnimatedGrid";
import MouseGlow from "@/components/effects/MouseGlow";

import AuthShowcase from "@/components/auth/AuthShowcase";
import LoginCard from "@/components/auth/LoginCard";

export default function LoginPage() {
  return (
    <GlassBackground>
      <MouseGlow />
      <AnimatedGrid />


      <main className="relative z-10 flex min-h-screen items-center justify-center px-6 py-10 lg:px-16">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-16">
          <AuthShowcase />
          <LoginCard />
        </div>
      </main>
    </GlassBackground>
  );
}