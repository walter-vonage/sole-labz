const express = require('express');
const utils = require('./utils');
const path = require('path');

const app = express();
app.use(express.json());

const publicPath = path.join(__dirname, 'public');
app.use(express.static(publicPath));

const PORT = process.env.VCR_PORT || 3000;

/**
 * Handy routes 
 */
const MiscRoutes = require('./routes/misc_routes');
MiscRoutes.action(app);

/**
 * All RCS arrive here
 */
app.post('/webhook', (req, res) => {
    
    const inbound = utils.parseInbound(req.body);    
    if (!inbound) {
        return res.status(200).json({ success: false, message: 'Invalid message' });
    }

    console.log('Inbound message:', inbound);

    const actionConfig = utils.findMatchingAction(inbound);    
    if (!actionConfig) {
        return res.status(200).json({ success: false, message: 'No matching action' });
    }

    utils.handleAction(inbound, actionConfig, res);
});

/**
 * VCR related
 */
app.get('/health', (req, res) => {
    res.status(200).json({ status: 'healthy' });
});

app.get('/debug/users', (req, res) => {
    res.status(200).json(utils.getAllData());
});

app.get('/debug/users/:phone', (req, res) => {
    const phone = req.params.phone;
    res.status(200).json(utils.getUserData(phone));
});


/**
 * This is VCR specific
 */
app.get('/_/health', async (req, res) => {
    res.sendStatus(200);
});

/**
 * This is VCR specific
 */
app.get('/_/metrics', async (req, res) => {
    res.sendStatus(200);
});


app.listen(PORT, () => {
    console.log(`RCS Webhook server listening on port ${PORT}`);
});