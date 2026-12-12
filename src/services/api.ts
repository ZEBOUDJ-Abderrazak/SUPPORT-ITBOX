/// <reference types="vite/client" />
import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  const adminDept = localStorage.getItem('adminDeptContext');
  if (adminDept) config.headers['X-Department-Context'] = adminDept;
  return config;
});

export default api;
