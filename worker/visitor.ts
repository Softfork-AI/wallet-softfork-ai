// One IPv6 subscriber usually holds a whole /64 and can use a new address for every request, so an
// IPv6 visitor counts as their /64, as visitor_network in the server's login.rs does.
export function visitorNetwork(address: string) {
  if (!address.includes(":")) return address;
  const [head, tail] = address.split("::");
  const front = head ? head.split(":") : [];
  const back = tail ? tail.split(":") : [];
  const groups = [...front, ...Array(8 - front.length - back.length).fill("0"), ...back];
  return `${groups.slice(0, 4).map((group) => parseInt(group, 16).toString(16)).join(":")}::/64`;
}
