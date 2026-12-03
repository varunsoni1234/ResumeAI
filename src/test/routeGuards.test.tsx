import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import {
  ActiveUserRoute,
  InactiveUserFallback,
  ProtectedRoute,
  PublicOnlyRoute,
  RootRedirect,
} from "@/components/RouteGuards";

const mockUseAuth = vi.fn();

vi.mock("@/context/AuthContext", () => ({
  useAuth: () => mockUseAuth(),
}));

describe("RouteGuards", () => {
  beforeEach(() => {
    mockUseAuth.mockReset();
  });

  it("redirects unauthenticated user from / to /login", () => {
    mockUseAuth.mockReturnValue({ user: null, loading: false });

    render(
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route path="/" element={<RootRedirect />} />
          <Route element={<PublicOnlyRoute />}>
            <Route path="/login" element={<div>Login Screen</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText("Login Screen")).toBeInTheDocument();
  });

  it("redirects unauthenticated user from protected /dashboard to /login", () => {
    mockUseAuth.mockReturnValue({ user: null, loading: false });

    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <Routes>
          <Route element={<PublicOnlyRoute />}>
            <Route path="/login" element={<div>Login Screen</div>} />
          </Route>
          <Route element={<ProtectedRoute />}>
            <Route path="/dashboard" element={<div>Dashboard Screen</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText("Login Screen")).toBeInTheDocument();
    expect(screen.queryByText("Dashboard Screen")).not.toBeInTheDocument();
  });

  it("redirects authenticated user from /login and / to /dashboard", () => {
    mockUseAuth.mockReturnValue({ user: { uid: "abc" }, loading: false });

    render(
      <MemoryRouter initialEntries={["/login"]}>
        <Routes>
          <Route path="/" element={<RootRedirect />} />
          <Route element={<PublicOnlyRoute />}>
            <Route path="/login" element={<div>Login Screen</div>} />
          </Route>
          <Route element={<ProtectedRoute />}>
            <Route path="/dashboard" element={<div>Dashboard Screen</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText("Dashboard Screen")).toBeInTheDocument();
    expect(screen.queryByText("Login Screen")).not.toBeInTheDocument();
  });

  it("allows inactive user on /dashboard but redirects away from all other pages", () => {
    const inactiveAuth = {
      user: { uid: "abc" },
      profile: { is_active: false },
      loading: false,
      profileLoading: false,
    };

    for (const blockedPath of ["/builder", "/themes", "/profile", "/contact", "/non-existent"]) {
      mockUseAuth.mockReturnValue(inactiveAuth);
      const { unmount } = render(
        <MemoryRouter initialEntries={[blockedPath]}>
          <Routes>
            <Route element={<ProtectedRoute />}>
              <Route path="/dashboard" element={<div>Dashboard Screen</div>} />
              <Route element={<ActiveUserRoute />}>
                <Route path="/builder" element={<div>Builder Screen</div>} />
                <Route path="/themes" element={<div>Themes Screen</div>} />
                <Route path="/profile" element={<div>Profile Screen</div>} />
                <Route path="/contact" element={<div>Contact Screen</div>} />
              </Route>
            </Route>
            <Route
              path="*"
              element={
                <InactiveUserFallback>
                  <div>Not Found Screen</div>
                </InactiveUserFallback>
              }
            />
          </Routes>
        </MemoryRouter>,
      );

      expect(screen.getByText("Dashboard Screen")).toBeInTheDocument();
      expect(screen.queryByText("Builder Screen")).not.toBeInTheDocument();
      expect(screen.queryByText("Themes Screen")).not.toBeInTheDocument();
      expect(screen.queryByText("Profile Screen")).not.toBeInTheDocument();
      expect(screen.queryByText("Contact Screen")).not.toBeInTheDocument();
      expect(screen.queryByText("Not Found Screen")).not.toBeInTheDocument();
      unmount();
    }
  });

  it("allows active users to visit /builder and other feature pages", () => {
    mockUseAuth.mockReturnValue({
      user: { uid: "abc" },
      profile: { is_active: true },
      loading: false,
      profileLoading: false,
    });

    render(
      <MemoryRouter initialEntries={["/builder"]}>
        <Routes>
          <Route element={<ProtectedRoute />}>
            <Route path="/dashboard" element={<div>Dashboard Screen</div>} />
            <Route element={<ActiveUserRoute />}>
              <Route path="/builder" element={<div>Builder Screen</div>} />
            </Route>
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText("Builder Screen")).toBeInTheDocument();
  });
});
