export default function DashboardHeader() {
  const hour = new Date().getHours();

  let greeting = "Good Evening";
  if (hour < 12) greeting = "Good Morning";
  else if (hour < 17) greeting = "Good Afternoon";

  return (
    <div className="mb-6">
      <h2 className="text-3xl font-bold text-slate-900 sm:text-4xl">
        {greeting}
      </h2>
      <p className="mt-1 text-sm text-slate-600 sm:text-base">
        Here&rsquo;s your WhatsApp CRM dashboard
      </p>
    </div>
  );
}