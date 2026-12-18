import axios, {
  AxiosError,
  type AxiosInstance,
  type AxiosRequestConfig,
  type InternalAxiosRequestConfig,
} from "axios";
import type { User } from "../types/user/user";

// API Configuration
const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:3000/api";

const PUBLIC_ROUTES = [
  "/auth/login",
  "/auth/register",
  "/auth/refresh-token",
  "/auth/admin/refresh-token",
  "/auth/forgot-password",
  "/auth/reset-password",
];

type RetryableRequestConfig = InternalAxiosRequestConfig & { _retry?: boolean };

const apiClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: { "Content-Type": "application/json" },
  // Admin access/refresh tokens are HTTP-only cookies owned by the API.
  withCredentials: true,
});

// Attach a Bearer token only when one is explicitly present (legacy sessions).
// Cookie-based admin sessions are authenticated by the backend middleware.
apiClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("accessToken");
    const isPublicRoute = PUBLIC_ROUTES.some((route) =>
      config.url?.includes(route)
    );

    if (token && !isPublicRoute) {
      config.headers.Authorization = `Bearer ${token}`;
    } else if (!token && config.headers?.Authorization) {
      delete config.headers.Authorization;
    }

    return config;
  },
  (error) => Promise.reject(error)
);

let refreshPromise: Promise<void> | null = null;

const clearAuthStorage = () => {
  localStorage.removeItem("accessToken");
  localStorage.removeItem("refreshToken");
  localStorage.removeItem("user");
};

const refreshAdminSession = async (): Promise<void> => {
  // The server reads refresh_token_admin from its HTTP-only cookie and
  // rotates both cookies in the response. Tokens are intentionally not
  // readable from JavaScript and are not returned in the JSON body.
  await axios.post(
    `${API_BASE_URL}/auth/admin/refresh-token`,
    {},
    { withCredentials: true, timeout: 30000 }
  );
};

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as RetryableRequestConfig | undefined;
    const requestUrl = originalRequest?.url ?? "";

    if (
      error.response?.status !== 401 ||
      !originalRequest ||
      originalRequest._retry ||
      PUBLIC_ROUTES.some((route) => requestUrl.includes(route))
    ) {
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    try {
      refreshPromise ??= refreshAdminSession().finally(() => {
        refreshPromise = null;
      });
      await refreshPromise;

      // Do not keep using a stale Authorization header. The newly rotated
      // access_token_admin cookie will be sent automatically by the browser.
      if (originalRequest.headers) {
        delete originalRequest.headers.Authorization;
      }
      return apiClient(originalRequest);
    } catch (refreshError) {
      clearAuthStorage();
      window.dispatchEvent(new CustomEvent("auth:session-expired"));
      return Promise.reject(refreshError);
    }
  }
);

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

export interface ApiError {
  success: false;
  message: string;
  details?: any;
}

export async function apiCall<T>(
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
  url: string,
  data?: any,
  config?: AxiosRequestConfig
): Promise<ApiResponse<T>> {
  try {
    const response = await apiClient.request<ApiResponse<T>>({
      ...config,
      method,
      url,
      data,
    });
    return response.data;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      throw error.response?.data || { success: false, message: "Network error" };
    }
    throw { success: false, message: "Unknown error occurred" };
  }
}

export default apiClient;
