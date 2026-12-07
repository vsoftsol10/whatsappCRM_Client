import { ClipboardList, CheckCircle2, LoaderCircle, Eye } from "lucide-react";

export default function TaskOverviewCard({ tasks }) {
  const total = tasks?.total ?? 0;
  const todo = tasks?.todo ?? 0;
  const inProgress = tasks?.inProgress ?? 0;
  const review = tasks?.review ?? 0;
  const completed = tasks?.completed ?? 0;

  const completion = total > 0 ? Math.round((completed / total) * 100) : 0;

  return (
    <div className="h-full rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
      {/* Header */}
      <div className="mb-5 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Task Overview</h2>
          <p className="mt-1 text-sm text-slate-600">Current task progress</p>
        </div>

        <div className="text-right">
          <p className="text-sm text-slate-600">Total tasks</p>
          <p className="text-2xl font-bold leading-tight text-slate-900">{total}</p>
        </div>
      </div>

      {/* Progress */}
      <div className="mb-5">
        <div className="mb-2 flex items-center justify-between text-sm">
          <span className="text-slate-700">Completion</span>
          <span className="font-semibold text-[#159A4B]">{completion}%</span>
        </div>

        <div
          role="progressbar"
          aria-valuenow={completion}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Task completion"
          className="h-2.5 overflow-hidden rounded-full bg-gray-200"
        >
          <div
            className="h-full rounded-full bg-[#22C55E] transition-all duration-700 motion-reduce:transition-none"
            style={{ width: `${completion}%` }}
          />
        </div>
      </div>

      {/* Status list */}
      <ul className="space-y-3">
        <StatusItem icon={ClipboardList} iconBg="bg-blue-100" color="text-blue-600" label="Todo" value={todo} />
        <StatusItem icon={LoaderCircle} iconBg="bg-amber-100" color="text-amber-600" label="In Progress" value={inProgress} />
        <StatusItem icon={Eye} iconBg="bg-violet-100" color="text-violet-600" label="Review" value={review} />
        <StatusItem icon={CheckCircle2} iconBg="bg-green-100" color="text-green-600" label="Completed" value={completed} />
      </ul>
    </div>
  );
}

function StatusItem({ icon: Icon, label, value, color, iconBg }) {
  return (
    <li className="flex items-center justify-between rounded-xl border border-gray-200 bg-white px-4 py-2.5">
      <div className="flex items-center gap-3">
        <span className={`flex h-10 w-10 items-center justify-center rounded-full ${iconBg}`}>
          <Icon size={19} strokeWidth={1.8} className={color} />
        </span>
        <span className="font-medium text-slate-800">{label}</span>
      </div>

      <span className="min-w-8 rounded-lg bg-gray-100 px-2.5 py-1 text-center text-sm font-semibold text-slate-800">
        {value}
      </span>
    </li>
  );
}