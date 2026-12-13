import { lazy, Suspense } from 'react'
import { HashRouter, Route, Routes } from 'react-router-dom'
import { ThemeProvider } from '@/context/ThemeContext'
import { AuthProvider } from '@/context/AuthContext'
import { ServerAuthProvider } from '@/context/ServerAuthContext'
import { ToastProvider } from '@/context/ToastContext'
import { LanguageProvider } from '@/context/LanguageContext'
import SessionRoute from '@/routes/SessionRoute'
import PublicRoute from '@/routes/PublicRoute'
import AuthLayout from '@/components/layout/AuthLayout'
import ErrorBoundary from '@/components/ui/ErrorBoundary'
import Spinner from '@/components/ui/Spinner'
import ModeLayout from '@/components/server/ModeLayout'
import ModeSwitch from '@/components/server/ModeSwitch'
const LandingPage = lazy(() => import('@/pages/LandingPage'))
const LoginPage = lazy(() => import('@/pages/LoginPage'))
const RegisterPage = lazy(() => import('@/pages/RegisterPage'))
const ForgotPasswordPage = lazy(() => import('@/pages/ForgotPasswordPage'))
const FeedPage = lazy(() => import('@/pages/FeedPage'))
const SavedPage = lazy(() => import('@/pages/SavedPage'))
const DraftsPage = lazy(() => import('@/pages/DraftsPage'))
const MemoriesPage = lazy(() => import('@/pages/MemoriesPage'))
const MarketplacePage = lazy(() => import('@/pages/MarketplacePage'))
const EventsPage = lazy(() => import('@/pages/EventsPage'))
const ModerationPage = lazy(() => import('@/pages/ModerationPage'))
const SearchPage = lazy(() => import('@/pages/SearchPage'))
const TagPage = lazy(() => import('@/pages/TagPage'))
const ProfilePage = lazy(() => import('@/pages/ProfilePage'))
const EditProfilePage = lazy(() => import('@/pages/EditProfilePage'))
const FriendsPage = lazy(() => import('@/pages/FriendsPage'))
const MessagesPage = lazy(() => import('@/pages/MessagesPage'))
const NotificationsPage = lazy(() => import('@/pages/NotificationsPage'))
const SettingsPage = lazy(() => import('@/pages/SettingsPage'))
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage'))
// Real-account pages, backed by Supabase.
const ServerEntryPage = lazy(() => import('@/pages/server/ServerEntryPage'))
const ServerLoginPage = lazy(() => import('@/pages/server/ServerLoginPage'))
const ServerRegisterPage = lazy(() => import('@/pages/server/ServerRegisterPage'))
const ServerFeedPage = lazy(() => import('@/pages/server/ServerFeedPage'))
const ServerProfilePage = lazy(() => import('@/pages/server/ServerProfilePage'))
const ServerFriendsPage = lazy(() => import('@/pages/server/ServerFriendsPage'))
const ServerMessagesPage = lazy(() => import('@/pages/server/ServerMessagesPage'))
const ServerNotificationsPage = lazy(() => import('@/pages/server/ServerNotificationsPage'))
const ServerMarketplacePage = lazy(() => import('@/pages/server/ServerMarketplacePage'))
const ServerEventsPage = lazy(() => import('@/pages/server/ServerEventsPage'))
const ServerSettingsPage = lazy(() => import('@/pages/server/ServerSettingsPage'))
const ServerUnavailablePage = lazy(() => import('@/pages/server/ServerUnavailablePage'))

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <ServerAuthProvider>
          <LanguageProvider>
            <ToastProvider>
              <ErrorBoundary>
                <HashRouter>
                  <Suspense fallback={<div className="grid min-h-screen place-items-center bg-canvas"><Spinner size="lg" /></div>}>
                    <Routes>
                      {/* The old pilot link keeps working and lands in the merged app. */}
                      <Route path="/server-chat" element={<ServerEntryPage />} />
                      {/* Real-account entry stays reachable even with a demo session open. */}
                      <Route path="/account/login" element={<ServerLoginPage />} />
                      <Route path="/account/register" element={<ServerRegisterPage />} />
                      <Route element={<PublicRoute />}>
                        <Route path="/" element={<LandingPage />} />
                        <Route element={<AuthLayout />}>
                          <Route path="/login" element={<LoginPage />} />
                          <Route path="/register" element={<RegisterPage />} />
                          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                        </Route>
                      </Route>

                      {/* One route table for both products; the session decides which page renders. */}
                      <Route element={<SessionRoute />}>
                        <Route element={<ModeLayout />}>
                          <Route path="/feed" element={<ModeSwitch server={<ServerFeedPage />} demo={<FeedPage />} />} />
                          <Route path="/profile" element={<ModeSwitch server={<ServerProfilePage />} demo={<ProfilePage />} />} />
                          <Route path="/profile/:id" element={<ModeSwitch server={<ServerProfilePage />} demo={<ProfilePage />} />} />
                          <Route path="/friends" element={<ModeSwitch server={<ServerFriendsPage />} demo={<FriendsPage />} />} />
                          <Route path="/messages" element={<ModeSwitch server={<ServerMessagesPage />} demo={<MessagesPage />} />} />
                          <Route path="/notifications" element={<ModeSwitch server={<ServerNotificationsPage />} demo={<NotificationsPage />} />} />
                          <Route path="/marketplace" element={<ModeSwitch server={<ServerMarketplacePage />} demo={<MarketplacePage />} />} />
                          <Route path="/events" element={<ModeSwitch server={<ServerEventsPage />} demo={<EventsPage />} />} />
                          <Route path="/settings" element={<ModeSwitch server={<ServerSettingsPage />} demo={<SettingsPage />} />} />
                          <Route path="/saved" element={<ModeSwitch server={<ServerUnavailablePage />} demo={<SavedPage />} />} />
                          <Route path="/drafts" element={<ModeSwitch server={<ServerUnavailablePage />} demo={<DraftsPage />} />} />
                          <Route path="/memories" element={<ModeSwitch server={<ServerUnavailablePage />} demo={<MemoriesPage />} />} />
                          <Route path="/moderation" element={<ModeSwitch server={<ServerUnavailablePage />} demo={<ModerationPage />} />} />
                          <Route path="/search" element={<ModeSwitch server={<ServerUnavailablePage />} demo={<SearchPage />} />} />
                          <Route path="/tag/:tag" element={<ModeSwitch server={<ServerUnavailablePage />} demo={<TagPage />} />} />
                          <Route path="/profile/edit" element={<ModeSwitch server={<ServerProfilePage />} demo={<EditProfilePage />} />} />
                          <Route path="*" element={<NotFoundPage />} />
                        </Route>
                      </Route>
                    </Routes>
                  </Suspense>
                </HashRouter>
              </ErrorBoundary>
            </ToastProvider>
          </LanguageProvider>
        </ServerAuthProvider>
      </AuthProvider>
    </ThemeProvider>
  )
}
