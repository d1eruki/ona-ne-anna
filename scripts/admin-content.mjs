import vue from "@vitejs/plugin-vue";
import { createServer } from "vite";
import { createSSRApp } from "vue";
import { renderToString } from "vue/server-renderer";

// Pre-render the same Vue tree in development and in the static build.
export function adminContent() {
  return {
    name: "ona-admin-content",
    transformIndexHtml: {
      order: "pre",
      async handler(html, ctx) {
        const server =
          ctx.server ??
          (await createServer({
            configFile: false,
            appType: "custom",
            server: {
              middlewareMode: true,
              hmr: false,
              ws: false,
              watch: null,
            },
            optimizeDeps: { noDiscovery: true },
            plugins: [vue()],
          }));
        try {
          const { default: App } = await server.ssrLoadModule("/src/App.vue");
          const { makeI18n } = await server.ssrLoadModule("/src/i18n.js");
          const markup = await renderToString(
            createSSRApp(App).use(makeI18n()),
          );
          return html.replace("<!--app-html-->", () => markup);
        } finally {
          if (!ctx.server) await server.close();
        }
      },
    },
  };
}
