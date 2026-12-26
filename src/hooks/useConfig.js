import { useQuery } from "@tanstack/react-query";
import { fetchConfig } from "../api/configApi";

// What the server says it offers. If the answer can't be fetched, eSewa is
// treated as unavailable: cash on delivery always works, so hiding a payment
// option that might not work is the safe choice.
export function useConfig() {
  const { data, isLoading } = useQuery({
    queryKey: ["config"],
    queryFn: fetchConfig,
    staleTime: Infinity,
    retry: 1,
  });

  return {
    isLoading,
    esewaEnabled: data?.payments?.esewa === true,
    esewaSimulated: data?.payments?.esewaSimulated === true,
  };
}