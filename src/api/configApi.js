import { request } from "./client";

// Which payment options the server currently offers
export const fetchConfig = () => request("/config");