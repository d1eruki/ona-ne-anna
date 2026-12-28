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
          const { makeI18n, pageMetadata } =
            await server.ssrLoadModule("/src/i18n.js");
          const i18n = makeI18n();
          const seo = pageMetadata(i18n.global.t);
          html = html.replace(
            /\{\{(title|description|siteName|socialDescription)\}\}/g,
            (_, key) =>
              seo[key]
                .replaceAll("&", "&amp;")
                .replaceAll("<", "&lt;")
                .replaceAll(">", "&gt;")
                .replaceAll('"', "&quot;"),
          );
          const markup = await renderToString(createSSRApp(App).use(i18n));
          return html.replace("<!--app-html-->", () => markup);
        } finally {
          if (!ctx.server) await server.close();
        }
      },
    },
  };
}
