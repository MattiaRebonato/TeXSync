import os from 'node:os';

/**
 * Discovers local network and Tailscale IP addresses.
 */
export function getNetworkInfo(port = 1234) {
  const interfaces = os.networkInterfaces();
  let tailscaleIp = null;
  let lanIp = null;

  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        // Tailscale IPv4 addresses are in the 100.64.0.0/10 range (100.64.0.0 - 100.127.255.255)
        if (iface.address.startsWith('100.')) {
          tailscaleIp = iface.address;
        } else if (!lanIp) {
          lanIp = iface.address;
        }
      }
    }
  }

  return {
    port,
    localUrl: `http://localhost:${port}`,
    lanUrl: lanIp ? `http://${lanIp}:${port}` : null,
    tailscaleUrl: tailscaleIp ? `http://${tailscaleIp}:${port}` : null,
    tailscaleIp,
    lanIp
  };
}
