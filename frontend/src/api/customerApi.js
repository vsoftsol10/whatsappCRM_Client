

import apiClient from "./apiClient";

// options (all optional - without them the full list comes back, as before):
//   page, limit      -> one page of customers (+ pagination info)
//   withStats        -> also return the KPI counts (total / whatsapp / ...)
//   idsOnly          -> only the ids of every matching customer
export const getCustomers = async (
  status = "",
  search = "",
  serviceId = "",
  options = {},
) => {
  const { page, limit, withStats, idsOnly } = options || {};

  const response = await apiClient.get("/api/customers", {
    params: {
      status,
      search,
      // optional: a service id, or "NONE" for customers without a service
      serviceId,
      page,
      limit,
      withStats: withStats ? "true" : undefined,
      idsOnly: idsOnly ? "true" : undefined,
    },
  });

  return response.data;
};

export const getCustomerById = async (id) => {
  const response = await apiClient.get(`/api/customers/${id}`);

  return response.data;
};

export const createCustomer = async (customerData) => {
  const response = await apiClient.post(
    "/api/customers",
    customerData
  );

  return response.data;
};

export const updateCustomer = async (
  id,
  customerData
) => {
  const response = await apiClient.put(
    `/api/customers/${id}`,
    customerData
  );

  return response.data;
};

export const deleteCustomer = async (id) => {
  const response = await apiClient.delete(
    `/api/customers/${id}`
  );

  return response.data;
};

/**
 * Delete many customers at once
 * ids = array of customer ids
 */
export const bulkDeleteCustomers = async (ids) => {
  const response = await apiClient.post(
    "/api/customers/bulk-delete",
    { ids }
  );

  return response.data;
};

/**
 * Preview customer Excel / CSV import
 */
export const previewCustomerImport = async (file) => {
  const formData = new FormData();

  formData.append("file", file);

  const response = await apiClient.post(
    "/api/customers/import/preview",
    formData,
    {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    }
  );

  return response.data;
};

/**
 * Import customers after preview confirmation
 */
export const importCustomers = async (
  rows,
  serviceIds = []
) => {
  const response = await apiClient.post(
    "/api/customers/import",
    {
      rows,
      serviceIds,
    }
  );

  return response.data;
};