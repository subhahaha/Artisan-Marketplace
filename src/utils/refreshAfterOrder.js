// An order changes what's in stock and adds to the buyer's order history, so
// tell the cache that both are out of date. They are refetched the next time
// they're shown, instead of showing numbers from before the order.
export function refreshAfterOrder(queryClient) {
  for (const key of ["orders", "baseProducts", "publicSellerProducts", "myProducts"]) {
    queryClient.invalidateQueries({ queryKey: [key] });
  }
}