// import { useState, useMemo } from "react";
// import {
//   X,
//   Sparkles,
//   Loader2,
//   CircleDollarSign,
//   Package,
//   CalendarDays,
//   PartyPopper,
//   Megaphone,
//   Gift,
//   HeartHandshake,
//   Headset,
//   ImagePlus,
// } from "lucide-react";

// import useTemplateStore from "../../store/templateStore";
// import { uploadTemplateHeaderImage } from "../../api/templateApi"; // 👈 NEW
// import toast from "react-hot-toast";
// // 👈 NEW: buttons (call / website / quick reply / copy code)
// import TemplateButtonsEditor, {
//   validateTemplateButtons,
// } from "./TemplateButtonsEditor";

// export default function CreateTemplateModal({ isOpen, onClose }) {
//   const { addTemplate, generateTemplate } = useTemplateStore();

//   const [formData, setFormData] = useState({
//     name: "",
//     category: "UTILITY",
//     purpose: "CUSTOM",
//     language: "en_US",

//     headerType: "NONE",
//     headerContent: "",

//     content: "",
//     footerContent: "",
//  buttons: [], // 👈 NEW
//  variableSamples: {},
//   });

//   const [aiPrompt, setAiPrompt] = useState("");
//   const [aiTone, setAiTone] = useState("Professional");

//   const [generating, setGenerating] = useState(false);
//   const [isSubmitting, setIsSubmitting] = useState(false);
//   const [uploadingHeader, setUploadingHeader] = useState(false); // 👈 NEW

//   const [errors, setErrors] = useState({});

//   // ==================================================
//   // DETECT VARIABLES IN BODY
//   // ==================================================

//   const detectedVariables = useMemo(() => {
//     const matches = [...formData.content.matchAll(/\{\{(\d+)\}\}/g)];
//     const unique = [...new Set(matches.map((m) => m[1]))];
//     return unique.sort((a, b) => Number(a) - Number(b));
//   }, [formData.content]);

//   const quickTemplates = [
//     {
//       label: "Welcome Message",
//       icon: HeartHandshake,
//       purpose: "WELCOME",
//       category: "UTILITY",
//     },
//     {
//       label: "Payment Reminder",
//       icon: CircleDollarSign,
//       purpose: "PAYMENT_REMINDER",
//       category: "UTILITY",
//     },
//     {
//       label: "Order Confirmation",
//       icon: Package,
//       purpose: "ORDER_CONFIRMATION",
//       category: "UTILITY",
//     },
//     {
//       label: "Appointment Reminder",
//       icon: CalendarDays,
//       purpose: "APPOINTMENT_REMINDER",
//       category: "UTILITY",
//     },
//     {
//       label: "Festival Wishes",
//       icon: PartyPopper,
//       purpose: "FESTIVAL_GREETING",
//       category: "MARKETING",
//     },
//     {
//       label: "Product Launch",
//       icon: Megaphone,
//       purpose: "PROMOTION",
//       category: "MARKETING",
//     },
//     {
//       label: "Offer Announcement",
//       icon: Gift,
//       purpose: "PROMOTION",
//       category: "MARKETING",
//     },
//     {
//       label: "Thank You Message",
//       icon: HeartHandshake,
//       purpose: "CUSTOM",
//       category: "UTILITY",
//     },
//     {
//       label: "Support Follow-up",
//       icon: Headset,
//       purpose: "SUPPORT_FOLLOW_UP",
//       category: "UTILITY",
//     },
//   ];

//   if (!isOpen) return null;

//   // ==================================================
//   // VALIDATION
//   // ==================================================

//   const validateForm = () => {
//     const newErrors = {};

//     if (!formData.name.trim()) {
//       newErrors.name = "Template name is required";
//     } else if (formData.name.trim().length < 3) {
//       newErrors.name = "Template name must be at least 3 characters";
//     }

//     if (!formData.category) {
//       newErrors.category = "Category is required";
//     }

//     if (!formData.purpose) {
//       newErrors.purpose = "Purpose is required";
//     }

//     if (!formData.language) {
//       newErrors.language = "Language is required";
//     }

//     // 👈 CHANGED: header validation is now type-aware
//     if (formData.headerType === "TEXT" && !formData.headerContent.trim()) {
//       newErrors.headerContent = "Header text is required";
//     }

//     if (
//       (formData.headerType === "IMAGE" ||
//         formData.headerType === "VIDEO" ||
//         formData.headerType === "DOCUMENT") &&
//       !formData.headerContent.trim()
//     ) {
//       newErrors.headerContent = `Please upload a sample ${formData.headerType.toLowerCase()} before saving`;
//     }

//     if (!formData.content.trim()) {
//       newErrors.content = "Template body is required";
//     } else if (formData.content.trim().length < 10) {
//       newErrors.content = "Template body must be at least 10 characters";
//     }

//     detectedVariables.forEach((varNum) => {
//       const sample = formData.variableSamples[varNum];
//       if (!sample || !sample.trim()) {
//         newErrors[`sample_${varNum}`] = `Sample value for {{${varNum}}} is required`;
//       }
//     });

//     setErrors(newErrors);

//     return Object.keys(newErrors).length === 0;
//   };

//   const handleChange = (e) => {
//     const { name, value } = e.target;

//     setFormData((prev) => ({
//       ...prev,
//       [name]: value,
//     }));

//     setErrors((prev) => ({
//       ...prev,
//       [name]: "",
//     }));
//   };

//   // 👈 NEW: when switching header type, clear whatever was in
//   // headerContent — a text heading and an uploaded image URL are
//   // never valid for each other's type, so don't let stale data
//   // silently carry over.
//   const handleHeaderTypeChange = (e) => {
//     setFormData((prev) => ({
//       ...prev,
//       headerType: e.target.value,
//       headerContent: "",
//     }));

//     setErrors((prev) => ({
//       ...prev,
//       headerContent: "",
//     }));
//   };

//   // 👈 NEW: actual file upload handler for IMAGE headers
//   const handleHeaderImageUpload = async (e) => {
//     const file = e.target.files?.[0];
//     if (!file) return;

//     if (!file.type.startsWith("image/")) {
//       toast.error("Please select an image file.");
//       return;
//     }

//     if (file.size > 5 * 1024 * 1024) {
//       toast.error("Image must be under 5MB (Meta's limit for header images).");
//       return;
//     }

//     try {
//       setUploadingHeader(true);

//       const result = await uploadTemplateHeaderImage(file);

//       setFormData((prev) => ({
//         ...prev,
//         headerContent: result.data.imageUrl,
//       }));

//       setErrors((prev) => ({
//         ...prev,
//         headerContent: "",
//       }));

//       toast.success("Sample image uploaded.");
//     } catch (error) {
//       console.error(error);
//       toast.error("Failed to upload sample image.");
//     } finally {
//       setUploadingHeader(false);
//     }
//   };

//   const handleSampleChange = (varNum, value) => {
//     setFormData((prev) => ({
//       ...prev,
//       variableSamples: {
//         ...prev.variableSamples,
//         [varNum]: value,
//       },
//     }));

//     setErrors((prev) => ({
//       ...prev,
//       [`sample_${varNum}`]: "",
//     }));
//   };

//   const handleQuickTemplate = (template) => {
//     if (isSubmitting || generating) return;

//     setAiPrompt(template.label);

//     setFormData((prev) => ({
//       ...prev,
//       category: template.category,
//       purpose: template.purpose,
//     }));

//     setErrors((prev) => ({
//       ...prev,
//       category: "",
//       purpose: "",
//     }));
//   };

//   const handleGenerateAI = async () => {
//     if (!aiPrompt.trim()) {
//       return toast.error("Please enter a topic.");
//     }

//     if (isSubmitting) return;

//     try {
//       setGenerating(true);

//       const content = await generateTemplate(aiPrompt, aiTone);

//       setFormData((prev) => ({
//         ...prev,
//         content,
//       }));

//       setErrors((prev) => ({
//         ...prev,
//         content: "",
//       }));

//       toast.success("Template generated successfully.");
//     } catch (error) {
//       console.error(error);
//       toast.error(
//         error?.response?.data?.message || "Failed to generate template."
//       );
//     } finally {
//       setGenerating(false);
//     }
//   };

//   const resetForm = () => {
//     setFormData({
//       name: "",
//       category: "UTILITY",
//       purpose: "CUSTOM",
//       language: "en_US",

//       headerType: "NONE",
//       headerContent: "",

//       content: "",
//       footerContent: "",
//  buttons: [], // 👈 NEW
//  variableSamples: {},
//     });

//     setAiPrompt("");
//     setAiTone("Professional");

//     setErrors({});

//     setGenerating(false);
//     setIsSubmitting(false);
//     setUploadingHeader(false);
//   };

//   const handleSubmit = async (e) => {
//     e.preventDefault();

//     if (isSubmitting) return;

//     if (generating) {
//       toast.error("Please wait until AI generation is complete.");
//       return;
//     }

//     if (uploadingHeader) {
//       toast.error("Please wait for the header image to finish uploading.");
//       return;
//     }

//     if (!validateForm()) return;

//     // 👈 NEW: check the buttons before saving
//     const buttonError = validateTemplateButtons(
//       formData.buttons,
//       formData.category
//     );

//     if (buttonError) {
//       toast.error(buttonError);
//       return;
//     }

//     try {
//       setIsSubmitting(true);

//       const bodyExamples = detectedVariables.map(
//         (varNum) => formData.variableSamples[varNum]
//       );

//       await addTemplate({
//         ...formData,
//         bodyExamples,
//       });

//       resetForm();
//       onClose();

//       // Success message (shown AFTER the popup is closed)
//       toast.success("Template saved as draft successfully!");
//     } catch (error) {
//       console.error("Failed to create template:", error);

//       if (error?.response?.status === 403) {
//         setIsSubmitting(false);
//         onClose();
//         return;
//       }

//       toast.error(
//         error?.response?.data?.message || "Failed to save template!"
//       );

//       setIsSubmitting(false);
//     }
//   };

//   const handleClose = () => {
//     if (isSubmitting) return;
//     if (generating) return;
//     if (uploadingHeader) return;
//     onClose();
//   };

//   return (
//     <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50">
//       <div className="flex min-h-screen items-center justify-center p-3 sm:p-4">
//         <div className="w-full max-w-4xl overflow-hidden rounded-2xl bg-white shadow-2xl">

//           <div className="flex items-center justify-between gap-4 bg-[#25D366] px-5 py-4 sm:px-6 sm:py-5">
//             <div>
//               <h2 className="break-words text-xl font-bold text-gray-800 sm:text-2xl">
//                 Create WhatsApp Template
//               </h2>
//               <p className="mt-1 text-sm text-gray-700">
//                 Create a template that can later be submitted to Meta for approval.
//               </p>
//             </div>

//             <button
//               type="button"
//               onClick={handleClose}
//               disabled={isSubmitting || generating || uploadingHeader}
//               className={`rounded-full p-2 transition ${
//                 isSubmitting || generating || uploadingHeader
//                   ? "cursor-not-allowed opacity-50"
//                   : "hover:bg-[#128C7E]"
//               }`}
//             >
//               <X size={22} />
//             </button>
//           </div>

//           <form
//             onSubmit={handleSubmit}
//             className="max-h-[78vh] space-y-6 overflow-y-auto p-5 sm:p-6"
//           >
//             {/* BASIC INFORMATION — unchanged */}
//             <div>
//               <h3 className="mb-4 text-lg font-semibold text-gray-800">
//                 Basic Information
//               </h3>

//               <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
//                 <div className="md:col-span-2">
//                   <label className="mb-2 block font-medium text-gray-700">
//                     Template Name <span className="text-red-500">*</span>
//                   </label>

//                   <input
//                     type="text"
//                     name="name"
//                     placeholder="Example: order_confirmation"
//                     value={formData.name}
//                     onChange={handleChange}
//                     disabled={isSubmitting}
//                     className={`w-full rounded-lg border px-4 py-3 outline-none ${
//                       errors.name
//                         ? "border-red-500"
//                         : "border-gray-300 focus:border-[#25D366]"
//                     } ${isSubmitting ? "cursor-not-allowed bg-gray-100" : ""}`}
//                   />

//                   <p className="mt-1 text-xs text-gray-500">
//                     Use a clear template name, for example: order_confirmation
//                   </p>

//                   {errors.name && (
//                     <p className="mt-1 text-sm text-red-500">{errors.name}</p>
//                   )}
//                 </div>

//                 <div>
//                   <label className="mb-2 block font-medium text-gray-700">
//                     Category <span className="text-red-500">*</span>
//                   </label>

//                   <select
//                     name="category"
//                     value={formData.category}
//                     onChange={handleChange}
//                     disabled={isSubmitting}
//                     className={`w-full rounded-lg border px-4 py-3 outline-none ${
//                       errors.category
//                         ? "border-red-500"
//                         : "border-gray-300 focus:border-[#25D366]"
//                     } ${isSubmitting ? "cursor-not-allowed bg-gray-100" : ""}`}
//                   >
//                     <option value="MARKETING">Marketing</option>
//                     <option value="UTILITY">Utility</option>
//                     <option value="AUTHENTICATION">Authentication</option>
//                   </select>

//                   <p className="mt-1 text-xs text-gray-500">
//                     This classification is used for Meta WhatsApp templates.
//                   </p>

//                   {errors.category && (
//                     <p className="mt-1 text-sm text-red-500">{errors.category}</p>
//                   )}
//                 </div>

//                 <div>
//                   <label className="mb-2 block font-medium text-gray-700">
//                     Purpose <span className="text-red-500">*</span>
//                   </label>

//                   <select
//                     name="purpose"
//                     value={formData.purpose}
//                     onChange={handleChange}
//                     disabled={isSubmitting}
//                     className={`w-full rounded-lg border px-4 py-3 outline-none ${
//                       errors.purpose
//                         ? "border-red-500"
//                         : "border-gray-300 focus:border-[#25D366]"
//                     } ${isSubmitting ? "cursor-not-allowed bg-gray-100" : ""}`}
//                   >
//                     <option value="WELCOME">Welcome</option>
//                     <option value="ORDER_CONFIRMATION">Order Confirmation</option>
//                     <option value="ORDER_UPDATE">Order Update</option>
//                     <option value="PAYMENT_REMINDER">Payment Reminder</option>
//                     <option value="APPOINTMENT_REMINDER">Appointment Reminder</option>
//                     <option value="SUPPORT_FOLLOW_UP">Support Follow-up</option>
//                     <option value="FESTIVAL_GREETING">Festival Greeting</option>
//                     <option value="PROMOTION">Promotion</option>
//                     <option value="CUSTOM">Custom</option>
//                   </select>

//                   {errors.purpose && (
//                     <p className="mt-1 text-sm text-red-500">{errors.purpose}</p>
//                   )}
//                 </div>

//                 <div>
//                   <label className="mb-2 block font-medium text-gray-700">
//                     Language <span className="text-red-500">*</span>
//                   </label>

//                   <select
//                     name="language"
//                     value={formData.language}
//                     onChange={handleChange}
//                     disabled={isSubmitting}
//                     className={`w-full rounded-lg border px-4 py-3 outline-none ${
//                       errors.language
//                         ? "border-red-500"
//                         : "border-gray-300 focus:border-[#25D366]"
//                     } ${isSubmitting ? "cursor-not-allowed bg-gray-100" : ""}`}
//                   >
//                     <option value="en_US">English (US)</option>
//                     <option value="en_GB">English (UK)</option>
//                     <option value="ta">Tamil</option>
//                     <option value="hi">Hindi</option>
//                   </select>

//                   {errors.language && (
//                     <p className="mt-1 text-sm text-red-500">{errors.language}</p>
//                   )}
//                 </div>
//               </div>
//             </div>

//             {/* ==================================================
//                 HEADER — now fully type-aware
//             ================================================== */}
//             <div className="border-t pt-5">
//               <h3 className="mb-4 text-lg font-semibold text-gray-800">Header</h3>

//               <div>
//                 <label className="mb-2 block font-medium text-gray-700">
//                   Header Type
//                 </label>

//                 <select
//                   name="headerType"
//                   value={formData.headerType}
//                   onChange={handleHeaderTypeChange} // 👈 CHANGED: clears headerContent on switch
//                   disabled={isSubmitting}
//                   className="w-full rounded-lg border border-gray-300 px-4 py-3 outline-none focus:border-[#25D366]"
//                 >
//                   <option value="NONE">No Header</option>
//                   <option value="TEXT">Text</option>
//                   <option value="IMAGE">Image</option>
//                   <option value="VIDEO">Video</option>
//                   <option value="DOCUMENT">Document</option>
//                 </select>

//                 <p className="mt-1 text-xs text-gray-500">
//                   Meta locks this in permanently once approved — a template
//                   approved with an image header can never later be sent with
//                   text or video instead.
//                 </p>
//               </div>

//               {/* TEXT header — plain text input */}
//               {formData.headerType === "TEXT" && (
//                 <div className="mt-4">
//                   <label className="mb-2 block font-medium text-gray-700">
//                     Header Text <span className="text-red-500">*</span>
//                   </label>

//                   <input
//                     type="text"
//                     name="headerContent"
//                     value={formData.headerContent}
//                     onChange={handleChange}
//                     disabled={isSubmitting}
//                     placeholder="Enter header text"
//                     className={`w-full rounded-lg border px-4 py-3 outline-none ${
//                       errors.headerContent
//                         ? "border-red-500"
//                         : "border-gray-300 focus:border-[#25D366]"
//                     } ${isSubmitting ? "cursor-not-allowed bg-gray-100" : ""}`}
//                   />

//                   {errors.headerContent && (
//                     <p className="mt-1 text-sm text-red-500">
//                       {errors.headerContent}
//                     </p>
//                   )}
//                 </div>
//               )}

//               {/* IMAGE header — real file upload, not a text field */}
//               {formData.headerType === "IMAGE" && (
//                 <div className="mt-4">
//                   <label className="mb-2 block font-medium text-gray-700">
//                     Sample Image <span className="text-red-500">*</span>
//                   </label>

//                   <p className="mb-2 text-xs text-gray-500">
//                     Upload a real sample image (JPEG/PNG, under 5MB). This is
//                     what Meta's reviewers see, and what gets referenced when
//                     the template is approved.
//                   </p>

//                   {!formData.headerContent ? (
//                     <label
//                       className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 transition ${
//                         isSubmitting || uploadingHeader
//                           ? "cursor-not-allowed opacity-50 border-gray-300"
//                           : "cursor-pointer border-[#25D366] bg-green-50 hover:bg-green-100"
//                       } ${errors.headerContent ? "border-red-500" : ""}`}
//                     >
//                       <input
//                         type="file"
//                         accept="image/jpeg,image/png,image/webp"
//                         onChange={handleHeaderImageUpload}
//                         disabled={isSubmitting || uploadingHeader}
//                         className="hidden"
//                       />

//                       {uploadingHeader ? (
//                         <>
//                           <Loader2 size={24} className="animate-spin text-[#25D366]" />
//                           <span className="mt-2 text-sm text-gray-600">
//                             Uploading...
//                           </span>
//                         </>
//                       ) : (
//                         <>
//                           <ImagePlus size={24} className="text-[#25D366]" />
//                           <span className="mt-2 text-sm text-gray-600">
//                             Click to upload sample image
//                           </span>
//                         </>
//                       )}
//                     </label>
//                   ) : (
//                     <div className="flex items-center gap-4 rounded-lg border border-gray-200 p-3">
//                       <img
//                         src={formData.headerContent}
//                         alt="Header sample"
//                         className="h-20 w-20 rounded-lg object-cover"
//                       />

//                       <button
//                         type="button"
//                         disabled={isSubmitting}
//                         onClick={() =>
//                           setFormData((prev) => ({
//                             ...prev,
//                             headerContent: "",
//                           }))
//                         }
//                         className="rounded-lg border border-gray-300 px-3 py-2 text-sm hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50"
//                       >
//                         Change Image
//                       </button>
//                     </div>
//                   )}

//                   {errors.headerContent && (
//                     <p className="mt-1 text-sm text-red-500">
//                       {errors.headerContent}
//                     </p>
//                   )}
//                 </div>
//               )}

//               {/* VIDEO / DOCUMENT — not built yet, clearly say so instead of accepting bad input */}
//               {(formData.headerType === "VIDEO" ||
//                 formData.headerType === "DOCUMENT") && (
//                 <div className="mt-4 rounded-lg border border-yellow-200 bg-yellow-50 p-4">
//                   <p className="text-sm text-yellow-800">
//                     {formData.headerType === "VIDEO" ? "Video" : "Document"}{" "}
//                     header uploads aren't supported yet in this form. Use
//                     Image or Text for now, or ask your developer to add
//                     upload support for this type.
//                   </p>
//                 </div>
//               )}
//             </div>

//             {/* BODY — unchanged */}
//             <div className="border-t pt-5">
//               <div className="mb-3 flex items-center justify-between gap-3">
//                 <div>
//                   <h3 className="text-lg font-semibold text-gray-800">Body</h3>
//                   <p className="text-sm text-gray-500">
//                     Write the main message of your template.
//                   </p>
//                 </div>

//                 <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-600">
//                   Required
//                 </span>
//               </div>

//               <textarea
//                 rows="7"
//                 name="content"
//                 placeholder={
//                   "Hello {{1}},\n\nYour order {{2}} has been confirmed.\n\nThank you for shopping with us."
//                 }
//                 value={formData.content}
//                 onChange={handleChange}
//                 disabled={isSubmitting}
//                 className={`w-full rounded-lg border px-4 py-3 outline-none ${
//                   errors.content
//                     ? "border-red-500"
//                     : "border-gray-300 focus:border-[#25D366]"
//                 } ${isSubmitting ? "cursor-not-allowed bg-gray-100" : ""}`}
//               />

//               <div className="mt-2 rounded-lg bg-gray-50 p-3">
//                 <p className="text-sm font-medium text-gray-700">Dynamic variables</p>
//                 <p className="mt-1 text-sm text-gray-500">
//                   Use variables such as{" "}
//                   <span className="font-semibold text-gray-700">{"{{1}}"}</span>,{" "}
//                   <span className="font-semibold text-gray-700">{"{{2}}"}</span> for
//                   dynamic customer information.
//                 </p>

//                 <div className="mt-2 flex flex-wrap gap-2">
//                   <button
//                     type="button"
//                     disabled={isSubmitting}
//                     onClick={() =>
//                       setFormData((prev) => ({
//                         ...prev,
//                         content: prev.content + (prev.content ? " " : "") + "{{1}}",
//                       }))
//                     }
//                     className="rounded-md border border-gray-300 bg-white px-3 py-1 text-sm hover:bg-gray-100"
//                   >
//                     + {"{{1}}"}
//                   </button>

//                   <button
//                     type="button"
//                     disabled={isSubmitting}
//                     onClick={() =>
//                       setFormData((prev) => ({
//                         ...prev,
//                         content: prev.content + (prev.content ? " " : "") + "{{2}}",
//                       }))
//                     }
//                     className="rounded-md border border-gray-300 bg-white px-3 py-1 text-sm hover:bg-gray-100"
//                   >
//                     + {"{{2}}"}
//                   </button>

//                   <button
//                     type="button"
//                     disabled={isSubmitting}
//                     onClick={() =>
//                       setFormData((prev) => ({
//                         ...prev,
//                         content: prev.content + (prev.content ? " " : "") + "{{3}}",
//                       }))
//                     }
//                     className="rounded-md border border-gray-300 bg-white px-3 py-1 text-sm hover:bg-gray-100"
//                   >
//                     + {"{{3}}"}
//                   </button>
//                 </div>
//               </div>

//               {errors.content && (
//                 <p className="mt-1 text-sm text-red-500">{errors.content}</p>
//               )}
//             </div>

//             {/* VARIABLE SAMPLES — unchanged */}
//             {detectedVariables.length > 0 && (
//               <div className="border-t pt-5">
//                 <h3 className="mb-2 text-lg font-semibold text-gray-800">
//                   Variable Samples
//                 </h3>

//                 <p className="mb-3 text-sm text-gray-500">
//                   Meta requires a realistic example value for every variable
//                   in your body text before it will review the template.
//                 </p>

//                 <div className="space-y-3">
//                   {detectedVariables.map((varNum) => (
//                     <div key={varNum}>
//                       <label className="mb-1 block text-sm font-medium text-gray-700">
//                         Sample value for {`{{${varNum}}}`}{" "}
//                         <span className="text-red-500">*</span>
//                       </label>

//                       <input
//                         type="text"
//                         value={formData.variableSamples[varNum] || ""}
//                         onChange={(e) =>
//                           handleSampleChange(varNum, e.target.value)
//                         }
//                         disabled={isSubmitting}
//                         placeholder={
//                           varNum === "1" ? "e.g. Rahul" : "e.g. ORD1234"
//                         }
//                         className={`w-full rounded-lg border px-4 py-2 outline-none ${
//                           errors[`sample_${varNum}`]
//                             ? "border-red-500"
//                             : "border-gray-300 focus:border-[#25D366]"
//                         } ${isSubmitting ? "cursor-not-allowed bg-gray-100" : ""}`}
//                       />

//                       {errors[`sample_${varNum}`] && (
//                         <p className="mt-1 text-sm text-red-500">
//                           {errors[`sample_${varNum}`]}
//                         </p>
//                       )}
//                     </div>
//                   ))}
//                 </div>
//               </div>
//             )}

//             {/* FOOTER — unchanged */}
//             <div className="border-t pt-5">
//               <h3 className="mb-2 text-lg font-semibold text-gray-800">Footer</h3>
//               <p className="mb-3 text-sm text-gray-500">
//                 Optional text displayed at the bottom of the message.
//               </p>

//               <input
//                 type="text"
//                 name="footerContent"
//                 value={formData.footerContent}
//                 onChange={handleChange}
//                 disabled={isSubmitting}
//                 placeholder="Example: Thank you for choosing us."
//                 className={`w-full rounded-lg border px-4 py-3 outline-none ${
//                   isSubmitting
//                     ? "cursor-not-allowed bg-gray-100"
//                     : "border-gray-300 focus:border-[#25D366]"
//                 }`}
//               />
//             </div>

//             {/* BUTTONS — NEW */}
//             <div className="border-t pt-5">
//               <TemplateButtonsEditor
//                 value={formData.buttons}
//                 onChange={(buttons) =>
//                   setFormData((prev) => ({ ...prev, buttons }))
//                 }
//                 category={formData.category}
//                 disabled={isSubmitting}
//               />
//             </div>

//             {/* AI GENERATOR — unchanged */}
//             <div className="border-t pt-5">
//               <div className="rounded-xl border bg-green-50 p-4">
//                 <div className="mb-3 flex items-center gap-2">
//                   <Sparkles size={18} className="text-green-600" />
//                   <div>
//                     <h3 className="font-semibold text-gray-800">
//                       AI Template Generator
//                     </h3>
//                     <p className="text-xs text-gray-600">
//                       Generate content for your template body.
//                     </p>
//                   </div>
//                 </div>

//                 <div className="mb-4">
//                   <label className="mb-2 block font-medium text-gray-700">
//                     Quick Templates
//                   </label>

//                   <div className="flex flex-wrap gap-2">
//                     {quickTemplates.map((item) => {
//                       const Icon = item.icon;

//                       return (
//                         <button
//                           key={item.label}
//                           type="button"
//                           disabled={isSubmitting || generating}
//                           onClick={() => handleQuickTemplate(item)}
//                           className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm transition ${
//                             aiPrompt === item.label
//                               ? "bg-green-600 text-white"
//                               : "border border-gray-300 bg-white hover:bg-green-50"
//                           } ${
//                             isSubmitting || generating
//                               ? "cursor-not-allowed opacity-50"
//                               : ""
//                           }`}
//                         >
//                           <Icon size={16} />
//                           {item.label}
//                         </button>
//                       );
//                     })}
//                   </div>
//                 </div>

//                 <input
//                   type="text"
//                   placeholder="Or describe your own template..."
//                   value={aiPrompt}
//                   onChange={(e) => setAiPrompt(e.target.value)}
//                   disabled={isSubmitting || generating}
//                   className={`mb-3 w-full rounded-lg border border-gray-300 bg-white px-4 py-3 outline-none focus:border-[#25D366] ${
//                     isSubmitting || generating
//                       ? "cursor-not-allowed bg-gray-100"
//                       : ""
//                   }`}
//                 />

//                 <div className="flex flex-col gap-3 sm:flex-row">
//                   <select
//                     value={aiTone}
//                     onChange={(e) => setAiTone(e.target.value)}
//                     disabled={isSubmitting || generating}
//                     className={`rounded-lg border border-gray-300 px-4 py-3 outline-none focus:border-[#25D366] ${
//                       isSubmitting || generating
//                         ? "cursor-not-allowed bg-gray-100"
//                         : ""
//                     }`}
//                   >
//                     <option value="Professional">Professional</option>
//                     <option value="Friendly">Friendly</option>
//                     <option value="Formal">Formal</option>
//                     <option value="Promotional">Promotional</option>
//                   </select>

//                   <button
//                     type="button"
//                     onClick={handleGenerateAI}
//                     disabled={generating || isSubmitting}
//                     className={`crm-primary-button flex flex-1 items-center justify-center gap-2 ${
//                       generating || isSubmitting
//                         ? "cursor-not-allowed opacity-70"
//                         : ""
//                     }`}
//                   >
//                     {generating ? (
//                       <>
//                         <Loader2 size={16} className="animate-spin" />
//                         Generating...
//                       </>
//                     ) : (
//                       <>
//                         <Sparkles size={16} />
//                         Generate with AI
//                       </>
//                     )}
//                   </button>
//                 </div>
//               </div>
//             </div>

//             <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-3">
//               <p className="text-sm font-medium text-yellow-800">Template status</p>
//               <p className="mt-1 text-sm text-yellow-700">
//                 New templates are saved as Drafts. Once Meta WhatsApp
//                 integration is connected, approved templates can be submitted
//                 to Meta for review.
//               </p>
//             </div>

//             <div className="mt-6 flex flex-col-reverse gap-3 border-t pt-4 sm:flex-row sm:justify-end">
//               <button
//                 type="button"
//                 onClick={handleClose}
//                 disabled={isSubmitting || generating || uploadingHeader}
//                 className={`crm-secondary-button ${
//                   isSubmitting || generating || uploadingHeader
//                     ? "cursor-not-allowed opacity-50"
//                     : ""
//                 }`}
//               >
//                 Cancel
//               </button>

//               <button
//                 type="submit"
//                 disabled={isSubmitting || generating || uploadingHeader}
//                 className={`crm-primary-button flex min-w-[160px] items-center justify-center gap-2 ${
//                   isSubmitting || generating || uploadingHeader
//                     ? "cursor-not-allowed opacity-70"
//                     : ""
//                 }`}
//               >
//                 {isSubmitting ? (
//                   <>
//                     <Loader2 size={18} className="animate-spin" />
//                     Saving...
//                   </>
//                 ) : (
//                   "Save as Draft"
//                 )}
//               </button>
//             </div>
//           </form>
//         </div>
//       </div>
//     </div>
//   );
// }



import { useState, useMemo } from "react";
import {
  X,
  Sparkles,
  Loader2,
  CircleDollarSign,
  Package,
  CalendarDays,
  PartyPopper,
  Megaphone,
  Gift,
  HeartHandshake,
  Headset,
  ImagePlus,
  Copy,
  Check,
} from "lucide-react";

import useTemplateStore from "../../store/templateStore";
import { uploadTemplateHeaderImage } from "../../api/templateApi"; // 👈 NEW
import toast from "react-hot-toast";
// 👈 NEW: buttons (call / website / quick reply / copy code)
import TemplateButtonsEditor, {
  validateTemplateButtons,
} from "./TemplateButtonsEditor";

export default function CreateTemplateModal({ isOpen, onClose }) {
  const { addTemplate, generateTemplate } = useTemplateStore();

  const [formData, setFormData] = useState({
    name: "",
    category: "UTILITY",
    purpose: "CUSTOM",
    language: "en_US",

    headerType: "NONE",
    headerContent: "",

    content: "",
    footerContent: "",
 buttons: [], // 👈 NEW
 variableSamples: {},
  });

  const [aiPrompt, setAiPrompt] = useState("");
  const [aiTone, setAiTone] = useState("Professional");
  const [aiResult, setAiResult] = useState("");
  const [copied, setCopied] = useState(false);

  const [generating, setGenerating] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadingHeader, setUploadingHeader] = useState(false); // 👈 NEW

  const [errors, setErrors] = useState({});

  // ==================================================
  // DETECT VARIABLES IN BODY
  // ==================================================

  const detectedVariables = useMemo(() => {
    const matches = [...formData.content.matchAll(/\{\{(\d+)\}\}/g)];
    const unique = [...new Set(matches.map((m) => m[1]))];
    return unique.sort((a, b) => Number(a) - Number(b));
  }, [formData.content]);

  const quickTemplates = [
    {
      label: "Welcome Message",
      icon: HeartHandshake,
      purpose: "WELCOME",
      category: "UTILITY",
    },
    {
      label: "Payment Reminder",
      icon: CircleDollarSign,
      purpose: "PAYMENT_REMINDER",
      category: "UTILITY",
    },
    {
      label: "Order Confirmation",
      icon: Package,
      purpose: "ORDER_CONFIRMATION",
      category: "UTILITY",
    },
    {
      label: "Appointment Reminder",
      icon: CalendarDays,
      purpose: "APPOINTMENT_REMINDER",
      category: "UTILITY",
    },
    {
      label: "Festival Wishes",
      icon: PartyPopper,
      purpose: "FESTIVAL_GREETING",
      category: "MARKETING",
    },
    {
      label: "Product Launch",
      icon: Megaphone,
      purpose: "PROMOTION",
      category: "MARKETING",
    },
    {
      label: "Offer Announcement",
      icon: Gift,
      purpose: "PROMOTION",
      category: "MARKETING",
    },
    {
      label: "Thank You Message",
      icon: HeartHandshake,
      purpose: "CUSTOM",
      category: "UTILITY",
    },
    {
      label: "Support Follow-up",
      icon: Headset,
      purpose: "SUPPORT_FOLLOW_UP",
      category: "UTILITY",
    },
  ];

  if (!isOpen) return null;

  // ==================================================
  // VALIDATION
  // ==================================================

  const validateForm = () => {
    const newErrors = {};

    if (!formData.name.trim()) {
      newErrors.name = "Template name is required";
    } else if (formData.name.trim().length < 3) {
      newErrors.name = "Template name must be at least 3 characters";
    }

    if (!formData.category) {
      newErrors.category = "Category is required";
    }

    if (!formData.purpose) {
      newErrors.purpose = "Purpose is required";
    }

    if (!formData.language) {
      newErrors.language = "Language is required";
    }

    // 👈 CHANGED: header validation is now type-aware
    if (formData.headerType === "TEXT" && !formData.headerContent.trim()) {
      newErrors.headerContent = "Header text is required";
    }

    if (
      (formData.headerType === "IMAGE" ||
        formData.headerType === "VIDEO" ||
        formData.headerType === "DOCUMENT") &&
      !formData.headerContent.trim()
    ) {
      newErrors.headerContent = `Please upload a sample ${formData.headerType.toLowerCase()} before saving`;
    }

    if (!formData.content.trim()) {
      newErrors.content = "Template body is required";
    } else if (formData.content.trim().length < 10) {
      newErrors.content = "Template body must be at least 10 characters";
    }

    detectedVariables.forEach((varNum) => {
      const sample = formData.variableSamples[varNum];
      if (!sample || !sample.trim()) {
        newErrors[`sample_${varNum}`] = `Sample value for {{${varNum}}} is required`;
      }
    });

    setErrors(newErrors);

    return Object.keys(newErrors).length === 0;
  };

  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));

    setErrors((prev) => ({
      ...prev,
      [name]: "",
    }));
  };

  // 👈 NEW: when switching header type, clear whatever was in
  // headerContent — a text heading and an uploaded image URL are
  // never valid for each other's type, so don't let stale data
  // silently carry over.
  const handleHeaderTypeChange = (e) => {
    setFormData((prev) => ({
      ...prev,
      headerType: e.target.value,
      headerContent: "",
    }));

    setErrors((prev) => ({
      ...prev,
      headerContent: "",
    }));
  };

  // 👈 NEW: actual file upload handler for IMAGE headers
  const handleHeaderImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Please select an image file.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image must be under 5MB (Meta's limit for header images).");
      return;
    }

    try {
      setUploadingHeader(true);

      const result = await uploadTemplateHeaderImage(file);

      setFormData((prev) => ({
        ...prev,
        headerContent: result.data.imageUrl,
      }));

      setErrors((prev) => ({
        ...prev,
        headerContent: "",
      }));

      toast.success("Sample image uploaded.");
    } catch (error) {
      console.error(error);
      toast.error("Failed to upload sample image.");
    } finally {
      setUploadingHeader(false);
    }
  };

  const handleSampleChange = (varNum, value) => {
    setFormData((prev) => ({
      ...prev,
      variableSamples: {
        ...prev.variableSamples,
        [varNum]: value,
      },
    }));

    setErrors((prev) => ({
      ...prev,
      [`sample_${varNum}`]: "",
    }));
  };

  const handleQuickTemplate = (template) => {
    if (isSubmitting || generating) return;

    setAiPrompt(template.label);
  };

  const handleGenerateAI = async () => {
    if (!aiPrompt.trim()) {
      return toast.error("Please enter a topic.");
    }

    if (isSubmitting) return;

    try {
      setGenerating(true);

      const content = await generateTemplate(aiPrompt, aiTone);

      // Only show the generated text. Nothing in the form is changed;
      // the user copies it and pastes it where needed.
      setAiResult(content || "");
      setCopied(false);

      toast.success("Content generated. Copy and paste it where needed.");
    } catch (error) {
      console.error(error);
      toast.error(
        error?.response?.data?.message || "Failed to generate template."
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleCopyAI = async () => {
    if (!aiResult) return;

    try {
      await navigator.clipboard.writeText(aiResult);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      toast.error("Could not copy. Please select the text and copy it.");
    }
  };

  const resetForm = () => {
    setFormData({
      name: "",
      category: "UTILITY",
      purpose: "CUSTOM",
      language: "en_US",

      headerType: "NONE",
      headerContent: "",

      content: "",
      footerContent: "",
 buttons: [], // 👈 NEW
 variableSamples: {},
    });

    setAiPrompt("");
    setAiTone("Professional");
    setAiResult("");
    setCopied(false);

    setErrors({});

    setGenerating(false);
    setIsSubmitting(false);
    setUploadingHeader(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (isSubmitting) return;

    if (generating) {
      toast.error("Please wait until AI generation is complete.");
      return;
    }

    if (uploadingHeader) {
      toast.error("Please wait for the header image to finish uploading.");
      return;
    }

    if (!validateForm()) return;

    // 👈 NEW: check the buttons before saving
    const buttonError = validateTemplateButtons(
      formData.buttons,
      formData.category
    );

    if (buttonError) {
      toast.error(buttonError);
      return;
    }

    try {
      setIsSubmitting(true);

      const bodyExamples = detectedVariables.map(
        (varNum) => formData.variableSamples[varNum]
      );

      await addTemplate({
        ...formData,
        bodyExamples,
      });

      resetForm();
      onClose();

      // Success message (shown AFTER the popup is closed)
      toast.success("Template saved as draft successfully!");
    } catch (error) {
      console.error("Failed to create template:", error);

      if (error?.response?.status === 403) {
        setIsSubmitting(false);
        onClose();
        return;
      }

      toast.error(
        error?.response?.data?.message || "Failed to save template!"
      );

      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    if (isSubmitting) return;
    if (generating) return;
    if (uploadingHeader) return;
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50">
      <div className="flex min-h-screen items-center justify-center p-3 sm:p-4">
        <div className="w-full max-w-4xl overflow-hidden rounded-2xl bg-white shadow-2xl">

          <div className="flex items-center justify-between gap-4 bg-[#25D366] px-5 py-4 sm:px-6 sm:py-5">
            <div>
              <h2 className="break-words text-xl font-bold text-gray-800 sm:text-2xl">
                Create WhatsApp Template
              </h2>
              <p className="mt-1 text-sm text-gray-700">
                Create a template that can later be submitted to Meta for approval.
              </p>
            </div>

            <button
              type="button"
              onClick={handleClose}
              disabled={isSubmitting || generating || uploadingHeader}
              className={`rounded-full p-2 transition ${
                isSubmitting || generating || uploadingHeader
                  ? "cursor-not-allowed opacity-50"
                  : "hover:bg-[#128C7E]"
              }`}
            >
              <X size={22} />
            </button>
          </div>

          <form
            onSubmit={handleSubmit}
            className="max-h-[78vh] space-y-6 overflow-y-auto p-5 sm:p-6"
          >
            {/* BASIC INFORMATION — unchanged */}
            <div>
              <h3 className="mb-4 text-lg font-semibold text-gray-800">
                Basic Information
              </h3>

              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <div className="md:col-span-2">
                  <label className="mb-2 block font-medium text-gray-700">
                    Template Name <span className="text-red-500">*</span>
                  </label>

                  <input
                    type="text"
                    name="name"
                    placeholder="Example: order_confirmation"
                    value={formData.name}
                    onChange={handleChange}
                    disabled={isSubmitting}
                    className={`w-full rounded-lg border px-4 py-3 outline-none ${
                      errors.name
                        ? "border-red-500"
                        : "border-gray-300 focus:border-[#25D366]"
                    } ${isSubmitting ? "cursor-not-allowed bg-gray-100" : ""}`}
                  />

                  <p className="mt-1 text-xs text-gray-500">
                    Use a clear template name, for example: order_confirmation
                  </p>

                  {errors.name && (
                    <p className="mt-1 text-sm text-red-500">{errors.name}</p>
                  )}
                </div>

                <div>
                  <label className="mb-2 block font-medium text-gray-700">
                    Category <span className="text-red-500">*</span>
                  </label>

                  <select
                    name="category"
                    value={formData.category}
                    onChange={handleChange}
                    disabled={isSubmitting}
                    className={`w-full rounded-lg border px-4 py-3 outline-none ${
                      errors.category
                        ? "border-red-500"
                        : "border-gray-300 focus:border-[#25D366]"
                    } ${isSubmitting ? "cursor-not-allowed bg-gray-100" : ""}`}
                  >
                    <option value="MARKETING">Marketing</option>
                    <option value="UTILITY">Utility</option>
                    <option value="AUTHENTICATION">Authentication</option>
                  </select>

                  <p className="mt-1 text-xs text-gray-500">
                    This classification is used for Meta WhatsApp templates.
                  </p>

                  {errors.category && (
                    <p className="mt-1 text-sm text-red-500">{errors.category}</p>
                  )}
                </div>

                <div>
                  <label className="mb-2 block font-medium text-gray-700">
                    Purpose <span className="text-red-500">*</span>
                  </label>

                  <select
                    name="purpose"
                    value={formData.purpose}
                    onChange={handleChange}
                    disabled={isSubmitting}
                    className={`w-full rounded-lg border px-4 py-3 outline-none ${
                      errors.purpose
                        ? "border-red-500"
                        : "border-gray-300 focus:border-[#25D366]"
                    } ${isSubmitting ? "cursor-not-allowed bg-gray-100" : ""}`}
                  >
                    <option value="WELCOME">Welcome</option>
                    <option value="ORDER_CONFIRMATION">Order Confirmation</option>
                    <option value="ORDER_UPDATE">Order Update</option>
                    <option value="PAYMENT_REMINDER">Payment Reminder</option>
                    <option value="APPOINTMENT_REMINDER">Appointment Reminder</option>
                    <option value="SUPPORT_FOLLOW_UP">Support Follow-up</option>
                    <option value="FESTIVAL_GREETING">Festival Greeting</option>
                    <option value="PROMOTION">Promotion</option>
                    <option value="CUSTOM">Custom</option>
                  </select>

                  {errors.purpose && (
                    <p className="mt-1 text-sm text-red-500">{errors.purpose}</p>
                  )}
                </div>

                <div>
                  <label className="mb-2 block font-medium text-gray-700">
                    Language <span className="text-red-500">*</span>
                  </label>

                  <select
                    name="language"
                    value={formData.language}
                    onChange={handleChange}
                    disabled={isSubmitting}
                    className={`w-full rounded-lg border px-4 py-3 outline-none ${
                      errors.language
                        ? "border-red-500"
                        : "border-gray-300 focus:border-[#25D366]"
                    } ${isSubmitting ? "cursor-not-allowed bg-gray-100" : ""}`}
                  >
                    <option value="en_US">English (US)</option>
                    <option value="en_GB">English (UK)</option>
                    <option value="ta">Tamil</option>
                    <option value="hi">Hindi</option>
                  </select>

                  {errors.language && (
                    <p className="mt-1 text-sm text-red-500">{errors.language}</p>
                  )}
                </div>
              </div>
            </div>

            {/* ==================================================
                HEADER — now fully type-aware
            ================================================== */}
            <div className="border-t pt-5">
              <h3 className="mb-4 text-lg font-semibold text-gray-800">Header</h3>

              <div>
                <label className="mb-2 block font-medium text-gray-700">
                  Header Type
                </label>

                <select
                  name="headerType"
                  value={formData.headerType}
                  onChange={handleHeaderTypeChange} // 👈 CHANGED: clears headerContent on switch
                  disabled={isSubmitting}
                  className="w-full rounded-lg border border-gray-300 px-4 py-3 outline-none focus:border-[#25D366]"
                >
                  <option value="NONE">No Header</option>
                  <option value="TEXT">Text</option>
                  <option value="IMAGE">Image</option>
                  <option value="VIDEO">Video</option>
                  <option value="DOCUMENT">Document</option>
                </select>

                <p className="mt-1 text-xs text-gray-500">
                  Meta locks this in permanently once approved — a template
                  approved with an image header can never later be sent with
                  text or video instead.
                </p>
              </div>

              {/* TEXT header — plain text input */}
              {formData.headerType === "TEXT" && (
                <div className="mt-4">
                  <label className="mb-2 block font-medium text-gray-700">
                    Header Text <span className="text-red-500">*</span>
                  </label>

                  <input
                    type="text"
                    name="headerContent"
                    value={formData.headerContent}
                    onChange={handleChange}
                    disabled={isSubmitting}
                    placeholder="Enter header text"
                    className={`w-full rounded-lg border px-4 py-3 outline-none ${
                      errors.headerContent
                        ? "border-red-500"
                        : "border-gray-300 focus:border-[#25D366]"
                    } ${isSubmitting ? "cursor-not-allowed bg-gray-100" : ""}`}
                  />

                  {errors.headerContent && (
                    <p className="mt-1 text-sm text-red-500">
                      {errors.headerContent}
                    </p>
                  )}
                </div>
              )}

              {/* IMAGE header — real file upload, not a text field */}
              {formData.headerType === "IMAGE" && (
                <div className="mt-4">
                  <label className="mb-2 block font-medium text-gray-700">
                    Sample Image <span className="text-red-500">*</span>
                  </label>

                  <p className="mb-2 text-xs text-gray-500">
                    Upload a real sample image (JPEG/PNG, under 5MB). This is
                    what Meta's reviewers see, and what gets referenced when
                    the template is approved.
                  </p>

                  {!formData.headerContent ? (
                    <label
                      className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 transition ${
                        isSubmitting || uploadingHeader
                          ? "cursor-not-allowed opacity-50 border-gray-300"
                          : "cursor-pointer border-[#25D366] bg-green-50 hover:bg-green-100"
                      } ${errors.headerContent ? "border-red-500" : ""}`}
                    >
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleHeaderImageUpload}
                        disabled={isSubmitting || uploadingHeader}
                        className="hidden"
                      />

                      {uploadingHeader ? (
                        <>
                          <Loader2 size={24} className="animate-spin text-[#25D366]" />
                          <span className="mt-2 text-sm text-gray-600">
                            Uploading...
                          </span>
                        </>
                      ) : (
                        <>
                          <ImagePlus size={24} className="text-[#25D366]" />
                          <span className="mt-2 text-sm text-gray-600">
                            Click to upload sample image
                          </span>
                        </>
                      )}
                    </label>
                  ) : (
                    <div className="flex items-center gap-4 rounded-lg border border-gray-200 p-3">
                      <img
                        src={formData.headerContent}
                        alt="Header sample"
                        className="h-20 w-20 rounded-lg object-cover"
                      />

                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() =>
                          setFormData((prev) => ({
                            ...prev,
                            headerContent: "",
                          }))
                        }
                        className="rounded-lg border border-gray-300 px-3 py-2 text-sm hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Change Image
                      </button>
                    </div>
                  )}

                  {errors.headerContent && (
                    <p className="mt-1 text-sm text-red-500">
                      {errors.headerContent}
                    </p>
                  )}
                </div>
              )}

              {/* VIDEO / DOCUMENT — not built yet, clearly say so instead of accepting bad input */}
              {(formData.headerType === "VIDEO" ||
                formData.headerType === "DOCUMENT") && (
                <div className="mt-4 rounded-lg border border-yellow-200 bg-yellow-50 p-4">
                  <p className="text-sm text-yellow-800">
                    {formData.headerType === "VIDEO" ? "Video" : "Document"}{" "}
                    header uploads aren't supported yet in this form. Use
                    Image or Text for now, or ask your developer to add
                    upload support for this type.
                  </p>
                </div>
              )}
            </div>

            {/* BODY — unchanged */}
            <div className="border-t pt-5">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold text-gray-800">Body</h3>
                  <p className="text-sm text-gray-500">
                    Write the main message of your template.
                  </p>
                </div>

                <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-600">
                  Required
                </span>
              </div>

              <textarea
                rows="7"
                name="content"
                placeholder={
                  "Hello {{1}},\n\nYour order {{2}} has been confirmed.\n\nThank you for shopping with us."
                }
                value={formData.content}
                onChange={handleChange}
                disabled={isSubmitting}
                className={`w-full rounded-lg border px-4 py-3 outline-none ${
                  errors.content
                    ? "border-red-500"
                    : "border-gray-300 focus:border-[#25D366]"
                } ${isSubmitting ? "cursor-not-allowed bg-gray-100" : ""}`}
              />

              <div className="mt-2 rounded-lg bg-gray-50 p-3">
                <p className="text-sm font-medium text-gray-700">Dynamic variables</p>
                <p className="mt-1 text-sm text-gray-500">
                  Use variables such as{" "}
                  <span className="font-semibold text-gray-700">{"{{1}}"}</span>,{" "}
                  <span className="font-semibold text-gray-700">{"{{2}}"}</span> for
                  dynamic customer information.
                </p>

                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() =>
                      setFormData((prev) => ({
                        ...prev,
                        content: prev.content + (prev.content ? " " : "") + "{{1}}",
                      }))
                    }
                    className="rounded-md border border-gray-300 bg-white px-3 py-1 text-sm hover:bg-gray-100"
                  >
                    + {"{{1}}"}
                  </button>

                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() =>
                      setFormData((prev) => ({
                        ...prev,
                        content: prev.content + (prev.content ? " " : "") + "{{2}}",
                      }))
                    }
                    className="rounded-md border border-gray-300 bg-white px-3 py-1 text-sm hover:bg-gray-100"
                  >
                    + {"{{2}}"}
                  </button>

                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() =>
                      setFormData((prev) => ({
                        ...prev,
                        content: prev.content + (prev.content ? " " : "") + "{{3}}",
                      }))
                    }
                    className="rounded-md border border-gray-300 bg-white px-3 py-1 text-sm hover:bg-gray-100"
                  >
                    + {"{{3}}"}
                  </button>
                </div>
              </div>

              {errors.content && (
                <p className="mt-1 text-sm text-red-500">{errors.content}</p>
              )}
            </div>

            {/* VARIABLE SAMPLES — unchanged */}
            {detectedVariables.length > 0 && (
              <div className="border-t pt-5">
                <h3 className="mb-2 text-lg font-semibold text-gray-800">
                  Variable Samples
                </h3>

                <p className="mb-3 text-sm text-gray-500">
                  Meta requires a realistic example value for every variable
                  in your body text before it will review the template.
                </p>

                <div className="space-y-3">
                  {detectedVariables.map((varNum) => (
                    <div key={varNum}>
                      <label className="mb-1 block text-sm font-medium text-gray-700">
                        Sample value for {`{{${varNum}}}`}{" "}
                        <span className="text-red-500">*</span>
                      </label>

                      <input
                        type="text"
                        value={formData.variableSamples[varNum] || ""}
                        onChange={(e) =>
                          handleSampleChange(varNum, e.target.value)
                        }
                        disabled={isSubmitting}
                        placeholder={
                          varNum === "1" ? "e.g. Rahul" : "e.g. ORD1234"
                        }
                        className={`w-full rounded-lg border px-4 py-2 outline-none ${
                          errors[`sample_${varNum}`]
                            ? "border-red-500"
                            : "border-gray-300 focus:border-[#25D366]"
                        } ${isSubmitting ? "cursor-not-allowed bg-gray-100" : ""}`}
                      />

                      {errors[`sample_${varNum}`] && (
                        <p className="mt-1 text-sm text-red-500">
                          {errors[`sample_${varNum}`]}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* FOOTER — unchanged */}
            <div className="border-t pt-5">
              <h3 className="mb-2 text-lg font-semibold text-gray-800">Footer</h3>
              <p className="mb-3 text-sm text-gray-500">
                Optional text displayed at the bottom of the message.
              </p>

              <input
                type="text"
                name="footerContent"
                value={formData.footerContent}
                onChange={handleChange}
                disabled={isSubmitting}
                placeholder="Example: Thank you for choosing us."
                className={`w-full rounded-lg border px-4 py-3 outline-none ${
                  isSubmitting
                    ? "cursor-not-allowed bg-gray-100"
                    : "border-gray-300 focus:border-[#25D366]"
                }`}
              />
            </div>

            {/* BUTTONS — NEW */}
            <div className="border-t pt-5">
              <TemplateButtonsEditor
                value={formData.buttons}
                onChange={(buttons) =>
                  setFormData((prev) => ({ ...prev, buttons }))
                }
                category={formData.category}
                disabled={isSubmitting}
              />
            </div>

            {/* AI GENERATOR — only generates text to copy, never fills the form */}
            <div className="border-t pt-5">
              <div className="rounded-xl border bg-green-50 p-4">
                <div className="mb-3 flex items-center gap-2">
                  <Sparkles size={18} className="text-green-600" />
                  <div>
                    <h3 className="font-semibold text-gray-800">
                      AI Template Generator
                    </h3>
                    <p className="text-xs text-gray-600">
                      Generate content, then copy and paste it into your template.
                    </p>
                  </div>
                </div>

                <div className="mb-4">
                  <label className="mb-2 block font-medium text-gray-700">
                    Quick Templates
                  </label>

                  <div className="flex flex-wrap gap-2">
                    {quickTemplates.map((item) => {
                      const Icon = item.icon;

                      return (
                        <button
                          key={item.label}
                          type="button"
                          disabled={isSubmitting || generating}
                          onClick={() => handleQuickTemplate(item)}
                          className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm transition ${
                            aiPrompt === item.label
                              ? "bg-green-600 text-white"
                              : "border border-gray-300 bg-white hover:bg-green-50"
                          } ${
                            isSubmitting || generating
                              ? "cursor-not-allowed opacity-50"
                              : ""
                          }`}
                        >
                          <Icon size={16} />
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <input
                  type="text"
                  placeholder="Or describe your own template..."
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  disabled={isSubmitting || generating}
                  className={`mb-3 w-full rounded-lg border border-gray-300 bg-white px-4 py-3 outline-none focus:border-[#25D366] ${
                    isSubmitting || generating
                      ? "cursor-not-allowed bg-gray-100"
                      : ""
                  }`}
                />

                <div className="flex flex-col gap-3 sm:flex-row">
                  <select
                    value={aiTone}
                    onChange={(e) => setAiTone(e.target.value)}
                    disabled={isSubmitting || generating}
                    className={`rounded-lg border border-gray-300 px-4 py-3 outline-none focus:border-[#25D366] ${
                      isSubmitting || generating
                        ? "cursor-not-allowed bg-gray-100"
                        : ""
                    }`}
                  >
                    <option value="Professional">Professional</option>
                    <option value="Friendly">Friendly</option>
                    <option value="Formal">Formal</option>
                    <option value="Promotional">Promotional</option>
                  </select>

                  <button
                    type="button"
                    onClick={handleGenerateAI}
                    disabled={generating || isSubmitting}
                    className={`crm-primary-button flex flex-1 items-center justify-center gap-2 ${
                      generating || isSubmitting
                        ? "cursor-not-allowed opacity-70"
                        : ""
                    }`}
                  >
                    {generating ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        Generating...
                      </>
                    ) : (
                      <>
                        <Sparkles size={16} />
                        Generate with AI
                      </>
                    )}
                  </button>
                </div>

                {aiResult && (
                  <div className="mt-4 rounded-lg border border-green-300 bg-white p-3">
                    <div className="mb-2 flex items-center justify-between">
                      <p className="text-sm font-medium text-gray-800">
                        Generated content
                      </p>
                      <button
                        type="button"
                        onClick={handleCopyAI}
                        className="flex items-center gap-1.5 rounded-md border border-green-600 px-3 py-1 text-xs font-semibold text-green-700 hover:bg-green-50"
                      >
                        {copied ? <Check size={14} /> : <Copy size={14} />}
                        {copied ? "Copied" : "Copy"}
                      </button>
                    </div>

                    <textarea
                      readOnly
                      value={aiResult}
                      rows={6}
                      className="w-full resize-y rounded-lg border border-gray-200 bg-gray-50 p-3 text-sm text-gray-800 outline-none"
                    />

                    <p className="mt-2 text-xs text-gray-500">
                      Copy this and paste it into the Message field above.
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-3">
              <p className="text-sm font-medium text-yellow-800">Template status</p>
              <p className="mt-1 text-sm text-yellow-700">
                New templates are saved as Drafts. Once Meta WhatsApp
                integration is connected, approved templates can be submitted
                to Meta for review.
              </p>
            </div>

            <div className="mt-6 flex flex-col-reverse gap-3 border-t pt-4 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={handleClose}
                disabled={isSubmitting || generating || uploadingHeader}
                className={`crm-secondary-button ${
                  isSubmitting || generating || uploadingHeader
                    ? "cursor-not-allowed opacity-50"
                    : ""
                }`}
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={isSubmitting || generating || uploadingHeader}
                className={`crm-primary-button flex min-w-[160px] items-center justify-center gap-2 ${
                  isSubmitting || generating || uploadingHeader
                    ? "cursor-not-allowed opacity-70"
                    : ""
                }`}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    Saving...
                  </>
                ) : (
                  "Save as Draft"
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}