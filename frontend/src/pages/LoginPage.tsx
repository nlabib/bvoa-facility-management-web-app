
import { useNavigate } from "@tanstack/react-router";

export default function LoginPage() {
  const navigate = useNavigate();

  const handleLogin = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();

    // TODO: Authenticate with Spring Boot backend

    navigate({ to: "/dashboard" });
  };

  return (
    <form onSubmit={handleLogin} className="space-y-4">
      <h1 className="text-2xl font-bold">Login</h1>

      <input
        type="email"
        placeholder="Email"
        required
        className="w-full rounded border p-2"
      />

      <input
        type="password"
        placeholder="Password"
        required
        className="w-full rounded border p-2"
      />

      <button
        type="submit"
        className="w-full cursor-pointer rounded bg-blue-600 p-2 text-white hover:bg-blue-700"
      >
        Login
      </button>
    </form>
  );
}
