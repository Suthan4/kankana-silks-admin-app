import axios, {
  AxiosError,
  type AxiosInstance,
  type AxiosRequestConfig,
} from "axios";
import type { User } from "../types/user/user";

// API Configuration
const API_BASE_URL =
  import.meta.env.VITE_API_URL || "http://localhost:3000/api";
  // "http://localhost:3000/api";

const PUBLIC_ROUTES = [
  "/auth/login",
  "/auth/register",
  "/auth/refresh-token",
  "/auth/admin/refresh-token",
  "/auth/forgot-password",
  "/auth/reset-password",
];

// Create axios instance
const apiClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    "Content-Type": "application/json",
  },
  withCredentials: true, // Important for cookies (refreshToken)
});

// Admin authentication uses only the admin HttpOnly cookies.
// Never read tokens from localStorage or attach Authorization headers.
apiClient.interceptors.request.use(
  (config) => {
    config.withCredentials = true;
    if (config.headers) {
      delete config.headers.Authorization;
      delete config.headers.authorization;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Refresh only failed authenticated admin requests. Auth endpoints never recurse.
apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as (AxiosRequestConfig & { _retry?: boolean }) | undefined;
    const url = originalRequest?.url ?? "";
    const isAuthEndpoint = [
      "/auth/login",
      "/auth/register",
      "/auth/refresh-token",
      "/auth/admin/refresh-token",
      "/auth/forgot-password",
      "/auth/reset-password",
    ].some((endpoint) => url.includes(endpoint));

    if (
      error.response?.status !== 401 ||
      !originalRequest ||
      originalRequest._retry ||
      isAuthEndpoint
    ) {
      return Promise.reject(error);
    }

    originalRequest._retry = true;
    try {
      await axios.post(
        `${API_BASE_URL}/auth/admin/refresh-token`,
        {},
        { withCredentials: true, timeout: 10000 },
      );
      return apiClient(originalRequest);
    } catch (refreshError) {
      clearAuthStorage();
      return Promise.reject(refreshError);
    }
  },
);

// Helpers
const clearAuthStorage = () => {
  localStorage.removeItem("accessToken");
  localStorage.removeItem("refreshToken");
  localStorage.removeItem("user");
};

// API Response wrapper type
export interface ApiResponse<T = any> {
  success: boolean;
  message?: string;
  data?: T;
}

export interface UsersListResponse {
  users: User[];
  pagination: Pagination;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

// API Error type
export interface ApiError {
  success: false;
  message: string;
  details?: any;
}

// Generic API call function with better typing
export async function apiCall<T>(
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
  url: string,
  data?: any,
  config?: AxiosRequestConfig
): Promise<ApiResponse<T>> {
  try {
    const response = await apiClient.request<ApiResponse<T>>({
      method,
      url,
      data,
      ...config,
    });
    return response.data;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      throw (
        error.response?.data || { success: false, message: "Network error" }
      );
    }
    throw { success: false, message: "Unknown error occurred" };
  }
}

export default apiClient;
