
import {
  ClipboardList,
  ListTodo,
  LoaderCircle,
  CheckCircle2,
} from "lucide-react";

export default function TaskStats({ tasks = [] }) {
  const count = (status) =>
    tasks.filter((task) => task.status === status).length;

  const stats = [
    {
      title: "Total Tasks",
      value: tasks.length,
      icon: ClipboardList,
    },
    {
      title: "Todo",
      value: count("TODO"),
      icon: ListTodo,
    },
    {
      title: "In Progress",
      value: count("IN_PROGRESS"),
      icon: LoaderCircle,
    },
    {
      title: "Completed",
      value: count("COMPLETED"),
      icon: CheckCircle2,
    },
  ];

  return (
    <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4 xl:gap-5">
      {stats.map(({ title, value, icon: Icon }) => (
        <div
          key={title}
          className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 transition hover:shadow-md"
        >
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 gap-y-1 sm:flex sm:justify-between sm:gap-3">
            <div className="contents sm:block sm:min-w-0">
              <p className="col-start-1 row-start-1 min-h-[2rem] text-xs font-medium text-slate-500 sm:min-h-0">
                {title}
              </p>

              <h2 className="col-span-2 row-start-2 text-2xl font-bold text-slate-900 sm:mt-3 sm:text-3xl">
                {value}
              </h2>
            </div>

            <div className="col-start-2 row-start-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-green-100">
              <Icon size={22} className="text-green-500" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
