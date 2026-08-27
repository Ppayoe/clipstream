const http = require('http');
let generate;

try {
    generate = require('youtube-po-token-generator').generate;
} catch (e) {
    console.log('youtube-po-token-generator not found');
}

const PORT = process.env.POT_PORT || 4416;

const server = http.createServer(async (req, res) => {
    if (req.url === '/ping' || req.url === '/v1/ping') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 'ok', version: '1.0.0' }));
        return;
    }

    try {
        if (!generate) {
            throw new Error('PO Token generator module not loaded');
        }
        const result = await generate();
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
            poToken: result.poToken,
            visitorData: result.visitorData,
            po_token: result.poToken,
            visitor_data: result.visitorData
        }));
    } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err.message }));
    }
});

server.listen(PORT, '127.0.0.1', () => {
    console.log(`POT Provider server running on http://127.0.0.1:${PORT}`);
});
