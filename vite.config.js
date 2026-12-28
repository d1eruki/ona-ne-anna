import { structurePlugin } from "@d1eruki/content-manifest/vite-plugin";
import { adminContent } from "./scripts/admin-content.mjs";
import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
import { imagetools, resolveConfigs } from "vite-imagetools";
import { networkInterfaces } from "node:os";

const images = imagetools({
  include: "**/assets/{images,admin-content}/**/*.{jpg,jpeg,png,webp,avif}",
  defaultDirectives(url) {
    const widths = url.pathname.includes("/images/decor/")
      ? "840;1680;original"
      : "240;840;original";
    return new URLSearchParams({
      format: "avif;webp",
      effort: "4",
      as: "picture",
      w: widths,
    });
  },
  resolveConfigs: (...args) =>
    resolveConfigs(...args).map((config) => ({
      ...config,
      quality: config.format === "avif" ? "55" : "82",
    })),
});
const mobile = {
  name: "mobile-url",
  configureServer(server) {
    const print = server.printUrls.bind(server);
    server.printUrls = () => {
      print();
      const ip = Object.entries(networkInterfaces())
        .filter(([name]) => /^(en|eth|wl)/.test(name))
        .flatMap(([, ips]) => ips)
        .find((ip) => ip.family === "IPv4" && !ip.internal);
      if (ip)
        console.log(
          `  Mobile: http://${ip.address}:${server.httpServer.address().port}/`,
        );
    };
  },
};
export default defineConfig(({ command }) => ({
  base: command === "build" ? "/ona-ne-anna/" : "/",
  server: { host: "0.0.0.0" },
  plugins: [
    structurePlugin(),
    vue(),
    adminContent(),
    tailwindcss(),
    mobile,
    command === "build" && images,
  ],
}));
