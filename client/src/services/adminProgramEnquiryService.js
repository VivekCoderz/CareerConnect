import api from "../api/api";

// C15: super admin view of career programme enquiries (C11 API).

// Public list of launched programmes, for the programme filter.
export const getProgramOptions = async () => {
  const response = await api.get("/programs");
  return response.data;
};

// { program?, status?, from?, to?, search?, page?, limit? } -> { enquiries, statusCounts, statuses, pagination }
export const getProgramEnquiries = async (params = {}) => {
  const response = await api.get("/admin/program-enquiries", { params });
  return response.data;
};

// { status, note? }: moves the enquiry and records the note in its history.
export const updateProgramEnquiry = async (id, data) => {
  const response = await api.patch(`/admin/program-enquiries/${id}`, data);
  return response.data;
};

// Same filters as the list, no paging. Returns the CSV as a Blob.
export const exportProgramEnquiriesCsv = async (params = {}) => {
  const response = await api.get("/admin/program-enquiries/export.csv", { params, responseType: "blob" });
  return response.data;
};

export const saveCsv = (blob, filename) => {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
};
