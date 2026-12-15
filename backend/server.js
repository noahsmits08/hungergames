const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { closeDatabase, getArenaData } = require("./database");

const projectRoot = path.join(__dirname, "..");
const frontendRoot = path.join(projectRoot, "frontend");
const port = Number(process.env.PORT) || 3000;
const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
};

function sendJson(response, statusCode, body) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(JSON.stringify(body));
}

function serveStatic(request, response, pathname) {
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    response.writeHead(400);
    response.end("Bad request");
    return;
  }

  const assetRequest = decodedPath.startsWith("/Assets/");
  const baseDirectory = assetRequest ? projectRoot : frontendRoot;
  const requestedPath = decodedPath === "/" ? "/index.html" : decodedPath;
  const filePath = path.resolve(baseDirectory, `.${requestedPath}`);
  if (!filePath.startsWith(`${baseDirectory}${path.sep}`)) {
    response.writeHead(403);
    response.end("Forbidden");
    return;
  }

  fs.stat(filePath, (error, stats) => {
    if (error || !stats.isFile()) {
      response.writeHead(404);
      response.end("Not found");
      return;
    }

    const contentType = mimeTypes[path.extname(filePath).toLowerCase()] || "application/octet-stream";
    response.writeHead(200, {
      "Content-Type": contentType,
      "Content-Length": stats.size,
      "X-Content-Type-Options": "nosniff",
    });
    if (request.method === "HEAD") {
      response.end();
      return;
    }

    const stream = fs.createReadStream(filePath);
    stream.on("error", (streamError) => {
      console.error(`Unable to read ${filePath}:`, streamError);
      if (!response.headersSent) response.writeHead(500);
      response.end("Unable to read file");
    });
    stream.pipe(response);
  });
}

const server = http.createServer((request, response) => {
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { Allow: "GET, HEAD" });
    response.end("Method not allowed");
    return;
  }

  let pathname;
  try {
    pathname = new URL(request.url, "http://localhost").pathname;
  } catch {
    response.writeHead(400);
    response.end("Bad request");
    return;
  }

  if (pathname === "/api/arena-data") {
    try {
      sendJson(response, 200, getArenaData());
    } catch (error) {
      console.error("Unable to read arena data:", error);
      sendJson(response, 500, { error: "Unable to load arena data." });
    }
    return;
  }

  serveStatic(request, response, pathname);
});

server.listen(port, () => {
  console.log(`Arena control room running at http://localhost:${port}`);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    server.close(() => {
      closeDatabase();
      process.exit(0);
    });
  });
}
