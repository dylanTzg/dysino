import { spawn } from "node:child_process";
import { once } from "node:events";
import { isIPv4 } from "node:net";

export async function freeboxAddress() {
  let ip = process.env.DYSINO_FREEBOX_IP?.trim();
  if (!ip) {
    try {
      const response = await fetch("https://api.ipify.org", {
        signal: AbortSignal.timeout(6000),
      });
      if (response.ok) ip = (await response.text()).trim();
    } catch {
      // L'adresse de la ligne peut aussi être indiquée manuellement.
    }
  }
  if (!isIPv4(ip ?? "")) {
    throw new Error("IPv4 introuvable. Indique l’IPv4 publique de la Freebox dans DYSINO_FREEBOX_IP.");
  }
  return "https://" + ip;
}

export function freeboxConfig(address, origin) {
  const { hostname } = new URL(address);
  return `{
	admin off
	auto_https disable_redirects
	https_port 8443
	default_sni ${hostname}
	servers {
		timeouts {
			read_header 8s
			read_body 15s
			idle 60s
		}
		max_header_size 16KB
	}
}

${address} {
	@foreign {
		header Origin *
		not header Origin ${address}
	}
	respond @foreign 403
	@blocked {
		not method GET HEAD POST
	}
	respond @blocked 405
	@unsupported {
		path /matchmake/*
		not path /matchmake/joinById/* /matchmake/reconnect/*
	}
	respond @unsupported 404
	request_body {
		max_size 8KB
	}
	header {
		-Server
		-Access-Control-Allow-Origin
		-Access-Control-Allow-Credentials
		X-Content-Type-Options nosniff
	}
	reverse_proxy ${origin} {
		header_up X-Dysino-Peer {http.request.remote.host}
		header_up -Authorization
		header_up -X-Real-IP
		header_up -X-Client-IP
	}
	tls {
		issuer acme {
			profile shortlived
			disable_http_challenge
		}
	}
}
`;
}

export function runFreebox(address, origin) {
  console.log("Publication Freebox sur " + address + ". Ctrl+C pour arrêter.");
  const child = spawn(
    process.platform === "win32" ? "caddy.exe" : "caddy",
    ["run", "--adapter", "caddyfile", "--config", "-"],
    { stdio: ["pipe", "inherit", "inherit"] },
  );
  const closed = once(child, "close").catch((error) => {
    console.error(error.code === "ENOENT"
      ? "Caddy introuvable. Installe Caddy 2.10.1 ou supérieur et relance."
      : error.message);
    return [1];
  });
  child.stdin.on("error", () => {
    // Caddy peut fermer son entrée en cas d'échec au démarrage.
  });
  child.stdin.end(freeboxConfig(address, origin));
  return { child, closed };
}
