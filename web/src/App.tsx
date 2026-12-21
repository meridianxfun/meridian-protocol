import React from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { WalletProvider } from "./context/WalletContext";
import { LanguageProvider } from "./context/LanguageContext";
import { Layout } from "./components/Layout";
import { HomePage } from "./pages/HomePage";
import { TokensPage } from "./pages/TokensPage";
import { TokenDetailPage } from "./pages/TokenDetailPage";
import { CreatePage } from "./pages/CreatePage";
import { SwapPage } from "./pages/SwapPage";
import { DeepXPage } from "./pages/DeepXPage";
import { ProfilePage } from "./pages/ProfilePage";
import { DocsPage } from "./pages/DocsPage";
import { StakePage } from "./pages/StakePage";
import { BurnPage } from "./pages/BurnPage";
import { LeaderboardPage } from "./pages/LeaderboardPage";
import { PoolsPage } from "./pages/PoolsPage";
import { ToolsPage } from "./pages/ToolsPage";

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen bg-[#FAFAF8] text-[#0B0D12] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-3xl bg-white border border-[#E2E4EA] p-6 text-center space-y-3 shadow-sm">
            <h1 className="font-serif text-2xl">Something went wrong</h1>
            <p className="text-xs text-[#525866] break-words">{this.state.error.message}</p>
            <button
              type="button"
              onClick={() => {
                this.setState({ error: null });
                window.location.href = "/tokens";
              }}
              className="swiss-btn-primary px-5 py-2.5 rounded-full text-xs font-semibold"
            >
              Reload MERIDIAN
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <WalletProvider>
          <BrowserRouter>
            <Layout>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/tokens" element={<TokensPage />} />
                <Route path="/tokens/:address" element={<TokenDetailPage />} />
                <Route path="/create" element={<CreatePage />} />
                <Route path="/swap" element={<SwapPage />} />
                <Route path="/bridge" element={<SwapPage initialMode="bridge" />} />
                <Route path="/pools" element={<PoolsPage />} />
                <Route path="/tools" element={<ToolsPage />} />
                <Route path="/deepx" element={<DeepXPage />} />
                <Route path="/stake" element={<StakePage />} />
                <Route path="/burn" element={<BurnPage />} />
                <Route path="/leaderboard" element={<LeaderboardPage />} />
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="/docs" element={<DocsPage />} />
                <Route path="/docs/:slug" element={<DocsPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Layout>
          </BrowserRouter>
        </WalletProvider>
      </LanguageProvider>
    </ErrorBoundary>
  );
}
