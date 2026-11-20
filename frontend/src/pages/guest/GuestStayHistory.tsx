import { useQuery } from "@tanstack/react-query";
import { rpc } from "../../services/rpc";

type StayHistory = { lastStay: string | null; years: { year: number; count: number }[] };

export default function GuestStayHistory({ guestId }: { guestId: number }) {
  const history = useQuery({
    queryKey: ["guest-stay-history", guestId],
    queryFn: () => rpc<StayHistory>("get_guest_stay_history", { p_guest_id: guestId }),
  });

  if (history.isLoading) return <p className="text-sm text-gray-500">Loading stay history…</p>;
  if (history.isError) return <p className="text-sm text-red-600">Could not load stay history.</p>;
  const data = history.data!;
  return <div className="guest-profile-panel mt-6">
    <h2 className="guest-profile-panel__title">Visit History</h2>
    <p className="mb-3 text-sm text-gray-700"><span className="font-medium">Last stay:</span> {data.lastStay ?? "No recorded stays"}</p>
    {data.years.length ? <details>
      <summary className="cursor-pointer text-sm font-medium text-blue-700">{data.years.reduce((total, item) => total + item.count, 0)} stay{data.years.reduce((total, item) => total + item.count, 0) === 1 ? "" : "s"} by year</summary>
      <ul className="mt-2 list-disc pl-5 text-sm text-gray-700">
        {data.years.map(({ year, count }) => <li key={year}>{year}: {count} stay{count === 1 ? "" : "s"}</li>)}
      </ul>
    </details> : <p className="text-sm text-gray-500">No recorded stays.</p>}
  </div>;
}
