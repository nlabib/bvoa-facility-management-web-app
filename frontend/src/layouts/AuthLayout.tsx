import { Outlet } from "@tanstack/react-router";

export function AuthLayout() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-gray-100 px-4 py-8 sm:px-6">
      <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 shadow-md sm:p-10 md:max-w-lg">
        <Outlet />
      </div>
    </main>
  );
}
