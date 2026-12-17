// import { useEffect } from "react";
// import { useNavigate, useParams } from "react-router-dom";

// import {
//   ArrowLeft,
//   Calendar,
//   Users,
//   MessageSquare,
//   User,
// } from "lucide-react";

// import useCampaignStore from "../store/campaignStore";
// import { getCampaignMessageText } from "../utils/campaignMessage";

// export default function CampaignDetails() {
//   const { id } = useParams();
//   const navigate = useNavigate();

//   const {
//     selectedCampaign,
//     fetchCampaignById,
//     isLoading,
//   } = useCampaignStore();

//   useEffect(() => {
//     fetchCampaignById(id);
//   }, [id]);

//   if (isLoading) {
//     return (
//       <div className="fixed inset-0 bg-black flex items-center justify-center z-50">
//         <h1 className="text-white text-2xl font-semibold animate-pulse">
//           Loading...
//         </h1>
//       </div>
//     );
//   }

//   if (!selectedCampaign) {
//     return (
//       <div className="crm-page">
//         <p>Campaign not found.</p>
//       </div>
//     );
//   }

//   return (
//     <div className="crm-page space-y-6">
//       {/* Header */}
//       <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
//         <button
//           onClick={() => navigate("/campaigns")}
//           className="inline-flex items-center gap-2 text-sm font-medium hover:text-[#128C7E]"
//         >
//           <ArrowLeft size={18} />
//           Back
//         </button>

//         <h1 className="crm-title break-words">
//           {selectedCampaign.name}
//         </h1>
//       </div>

//       {/* Campaign Info */}
//       <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

//         <div className="crm-page-surface p-5">
//           <h2 className="font-semibold mb-4">
//             Campaign Information
//           </h2>

//           <div className="space-y-3">

//             <div className="flex flex-wrap justify-between gap-2">
//               <span>Status</span>
//               <span className="font-semibold">
//                 {selectedCampaign.status}
//               </span>
//             </div>

//             <div className="flex flex-wrap justify-between gap-2">
//               <span>Type</span>
//               <span className="font-semibold">
//                 {selectedCampaign.type}
//               </span>
//             </div>

//             <div className="flex flex-wrap justify-between gap-2">
//               <span>Audience</span>
//               <span className="font-semibold">
//                 {selectedCampaign.audienceCount}
//               </span>
//             </div>

//           </div>
//         </div>

//         <div className="crm-page-surface p-5">
//           <h2 className="font-semibold mb-4">
//             Schedule
//           </h2>

//           <div className="space-y-3">

//             <div className="flex items-center gap-2 break-words">
//               <User size={18} />
//               <span>
//                 {selectedCampaign.createdBy?.name}
//               </span>
//             </div>

//             <div className="flex items-center gap-2">
//               <Calendar size={18} />
//               <span>
//                 {new Date(
//                   selectedCampaign.createdAt
//                 ).toLocaleString()}
//               </span>
//             </div>

//             <div className="flex items-center gap-2">
//               <Calendar size={18} />
//               <span>
//                 {selectedCampaign.scheduledAt
//                   ? new Date(
//                       selectedCampaign.scheduledAt
//                     ).toLocaleString()
//                   : "Not Scheduled"}
//               </span>
//             </div>

//           </div>
//         </div>

//       </div>

//       {/* Message */}
//         <div className="crm-page-surface p-5">
//         <div className="flex items-center gap-2 mb-4">
//           <MessageSquare size={20} />
//           <h2 className="font-semibold">
//             Message
//           </h2>
//         </div>

//         <div className="whitespace-pre-wrap break-words rounded-lg border p-4">
//           {getCampaignMessageText(selectedCampaign)}
//         </div>
//       </div>

//       {/* Audience */}
//       <div className="crm-page-surface p-5">
//         <div className="flex items-center gap-2 mb-4">
//           <Users size={20} />
//           <h2 className="font-semibold">
//             Recipients
//           </h2>
//         </div>

//         <div className="overflow-x-auto">

//           <table className="w-full min-w-[640px] border">

//             <thead className="bg-gray-100">

//               <tr>
//                 <th className="p-3 text-left">
//                   Name
//                 </th>

//                 <th className="p-3 text-left">
//                   Phone
//                 </th>

//                 <th className="p-3 text-left">
//                   Email
//                 </th>
//               </tr>

//             </thead>

//             <tbody>

//               {selectedCampaign.recipients.map(
//                 (recipient) => (
//                   <tr
//                     key={recipient.id}
//                     className="border-t"
//                   >
//                     <td className="p-3">
//                       {recipient.customer?.name}
//                     </td>

//                     <td className="p-3">
//                       {recipient.customer?.phone}
//                     </td>

//                     <td className="p-3">
//                       {recipient.customer?.email}
//                     </td>
//                   </tr>
//                 )
//               )}

//             </tbody>

//           </table>

//         </div>
//       </div>
//     </div>
//   );
// }


import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import {
  ArrowLeft,
  Calendar,
  Users,
  MessageSquare,
  User,
} from "lucide-react";

import useCampaignStore from "../store/campaignStore";
import { getCampaignMessageText } from "../utils/campaignMessage";

// NEW: delivery status of each customer
const STATUS_LABEL = {
  PENDING: "Pending",
  SENT: "Sent",
  DELIVERED: "Delivered",
  READ: "Read",
  FAILED: "Failed",
};

const STATUS_STYLE = {
  PENDING: "bg-slate-100 text-slate-700",
  SENT: "bg-amber-100 text-amber-800",
  DELIVERED: "bg-green-100 text-green-800",
  READ: "bg-blue-100 text-blue-800",
  FAILED: "bg-red-100 text-red-700",
};

const FILTERS = [
  { key: "ALL", label: "All" },
  { key: "DELIVERED", label: "Received" },
  { key: "READ", label: "Read" },
  { key: "FAILED", label: "Failed" },
  { key: "WAITING", label: "Waiting" },
];

// "Received" = delivered or read. "Waiting" = accepted by WhatsApp but no
// delivery report yet.
const matchesFilter = (status, filter) => {
  if (filter === "ALL") return true;
  if (filter === "DELIVERED") return status === "DELIVERED" || status === "READ";
  if (filter === "WAITING") return status === "SENT" || status === "PENDING";
  return status === filter;
};

export default function CampaignDetails() {
  const { id } = useParams();
  const navigate = useNavigate();

  // NEW: which recipients to show (All / Delivered / Read / Failed / Waiting)
  const [filter, setFilter] = useState("ALL");

  const {
    selectedCampaign,
    fetchCampaignById,
    isLoading,
  } = useCampaignStore();

  useEffect(() => {
    fetchCampaignById(id);
  }, [id]);

  if (isLoading) {
    return (
      <div className="fixed inset-0 bg-black flex items-center justify-center z-50">
        <h1 className="text-white text-2xl font-semibold animate-pulse">
          Loading...
        </h1>
      </div>
    );
  }

  if (!selectedCampaign) {
    return (
      <div className="crm-page">
        <p>Campaign not found.</p>
      </div>
    );
  }

  const recipients = selectedCampaign.recipients || [];

  const counts = Object.fromEntries(
    FILTERS.map((item) => [
      item.key,
      recipients.filter((r) => matchesFilter(r.status, item.key)).length,
    ])
  );

  const visibleRecipients = recipients.filter((r) =>
    matchesFilter(r.status, filter)
  );

  return (
    <div className="crm-page space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <button
          onClick={() => navigate("/campaigns")}
          className="inline-flex items-center gap-2 text-sm font-medium hover:text-[#128C7E]"
        >
          <ArrowLeft size={18} />
          Back
        </button>

        <h1 className="crm-title break-words">
          {selectedCampaign.name}
        </h1>
      </div>

      {/* Campaign Info */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

        <div className="crm-page-surface p-5">
          <h2 className="font-semibold mb-4">
            Campaign Information
          </h2>

          <div className="space-y-3">

            <div className="flex flex-wrap justify-between gap-2">
              <span>Status</span>
              <span className="font-semibold">
                {selectedCampaign.status}
              </span>
            </div>

            <div className="flex flex-wrap justify-between gap-2">
              <span>Type</span>
              <span className="font-semibold">
                {selectedCampaign.type}
              </span>
            </div>

            <div className="flex flex-wrap justify-between gap-2">
              <span>Audience</span>
              <span className="font-semibold">
                {selectedCampaign.audienceCount}
              </span>
            </div>

          </div>
        </div>

        <div className="crm-page-surface p-5">
          <h2 className="font-semibold mb-4">
            Schedule
          </h2>

          <div className="space-y-3">

            <div className="flex items-center gap-2 break-words">
              <User size={18} />
              <span>
                {selectedCampaign.createdBy?.name}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <Calendar size={18} />
              <span>
                {new Date(
                  selectedCampaign.createdAt
                ).toLocaleString()}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <Calendar size={18} />
              <span>
                {selectedCampaign.scheduledAt
                  ? new Date(
                      selectedCampaign.scheduledAt
                    ).toLocaleString()
                  : "Not Scheduled"}
              </span>
            </div>

          </div>
        </div>

      </div>

      {/* Message */}
        <div className="crm-page-surface p-5">
        <div className="flex items-center gap-2 mb-4">
          <MessageSquare size={20} />
          <h2 className="font-semibold">
            Message
          </h2>
        </div>

        <div className="whitespace-pre-wrap break-words rounded-lg border p-4">
          {getCampaignMessageText(selectedCampaign)}
        </div>
      </div>

      {/* Audience */}
      <div className="crm-page-surface p-5">
        <div className="flex items-center gap-2 mb-4">
          <Users size={20} />
          <h2 className="font-semibold">
            Recipients
          </h2>
        </div>

        {/* NEW: delivery summary + filter */}
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {FILTERS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setFilter(item.key)}
              className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                filter === item.key
                  ? "border-green-600 bg-green-600 text-white"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {item.label} ({counts[item.key]})
            </button>
          ))}

          <button
            type="button"
            onClick={() => fetchCampaignById(id)}
            className="ml-auto rounded-full border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Refresh
          </button>
        </div>

        <div className="overflow-x-auto">

          <table className="w-full min-w-[760px] border">

            <thead className="bg-gray-100">

              <tr>
                <th className="p-3 text-left">
                  Name
                </th>

                <th className="p-3 text-left">
                  Phone
                </th>

                <th className="p-3 text-left">
                  Email
                </th>

                <th className="p-3 text-left">
                  Status
                </th>

                <th className="p-3 text-left">
                  Reason
                </th>
              </tr>

            </thead>

            <tbody>

              {visibleRecipients.map(
                (recipient) => (
                  <tr
                    key={recipient.id}
                    className="border-t"
                  >
                    <td className="p-3">
                      {recipient.customer?.name}
                    </td>

                    <td className="p-3">
                      {recipient.customer?.phone}
                    </td>

                    <td className="p-3">
                      {recipient.customer?.email}
                    </td>

                    <td className="p-3">
                      <span
                        className={`inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${
                          STATUS_STYLE[recipient.status] ||
                          STATUS_STYLE.PENDING
                        }`}
                      >
                        {STATUS_LABEL[recipient.status] || recipient.status}
                      </span>
                    </td>

                    <td className="p-3 text-sm text-red-600 break-words">
                      {recipient.status === "FAILED"
                        ? recipient.failureReason || "Not delivered"
                        : ""}
                    </td>
                  </tr>
                )
              )}

              {visibleRecipients.length === 0 && (
                <tr className="border-t">
                  <td
                    colSpan={5}
                    className="p-4 text-center text-sm text-gray-500"
                  >
                    No customers in this list.
                  </td>
                </tr>
              )}

            </tbody>

          </table>

        </div>
      </div>
    </div>
  );
}
