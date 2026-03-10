const axios = require('axios');
const Config = require('./config');

const http = axios.create({
    baseURL: 'https://api.nexmo.com',
    timeout: 10000,
    validateStatus: () => true
});

function generateToken() {
    return Config.data.JWT;
}

function sendRCS(data, callback) {
    try {
        const config = {
            method: 'post',
            maxBodyLength: Infinity,
            url: 'https://api.nexmo.com/v1/messages',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': 'Bearer ' + generateToken()
            },
            data
        };
        
        axios.request(config)
            .then((response) => {
                console.log(JSON.stringify(response.data));
                callback({
                    success: true,
                    data: response.data
                });
            })
            .catch((error) => {
                console.log(error.message);
                callback({
                    success: false,
                    message: error.message
                });
            });
    } catch (ex) {
        console.log(ex.message);
        callback({
            success: false,
            message: ex.message
        });
    }
}

function sendRCSText(to, message, webhook_url, callback) {
    const from = Config.data.FROM;
    if (!from || !to) {
        callback({ success: false, message: 'Invalid data' });
        return;
    }
    
    const data = JSON.stringify({
        "message_type": "text",
        "text": message,
        "to": to,
        "from": from,
        "channel": "rcs",
        ...(webhook_url && { "webhook_url": webhook_url })
    });
    
    sendRCS(data, callback);
}

function sendRCSVideo(to, videoUrl, webhook_url, callback) {
    const from = Config.data.FROM;
    if (!from || !to || !videoUrl) {
        callback({ success: false, message: 'Invalid data' });
        return;
    }
    
    const data = JSON.stringify({
        "message_type": "video",
        "video": { "url": videoUrl },
        "to": to,
        "from": from,
        "channel": "rcs",
        ...(webhook_url && { "webhook_url": webhook_url })
    });
    
    sendRCS(data, callback);
}

function sendRCSButtons(to, message, buttons, webhook_url, callback) {
    const from = Config.data.FROM;
    if (!from || !to || !message || !buttons) {
        callback({ success: false, message: 'Invalid data' });
        return;
    }
    
    const data = JSON.stringify({
        "message_type": "custom",
        "custom": {
            "contentMessage": {
                "text": message,
                "suggestions": buttons
            }
        },
        "to": to,
        "from": from,
        "channel": "rcs",
        "webhook_url": webhook_url
    });
    
    sendRCS(data, callback);
}

function sendRCSCard(to, card, webhook_url, callback) {
    const from = Config.data.FROM;
    if (!from || !to || !card) {
        callback({ success: false, message: 'Invalid data' });
        return;
    }
    
    const data = JSON.stringify({
        "message_type": "custom",
        "custom": {
            "contentMessage": {
                "richCard": {
                    "standaloneCard": {
                        "thumbnailImageAlignment": "LEFT",
                        "cardOrientation": "VERTICAL",
                        "cardContent": card
                    }
                }
            }
        },
        "to": to,
        "from": from,
        "channel": "rcs",
        "webhook_url": webhook_url
    });
    
    sendRCS(data, callback);
}

function sendRCSCarousel(to, cards, webhook_url, callback) {
    const from = Config.data.FROM;
    if (!from || !to || !cards) {
        callback({ success: false, message: 'Invalid data' });
        return;
    }
    
    const data = JSON.stringify({
        "message_type": "custom",
        "custom": {
            "contentMessage": {
                "richCard": {
                    "carouselCard": {
                        "cardWidth": "MEDIUM",
                        "cardContents": cards
                    }
                }
            }
        },
        "to": to,
        "from": from,
        "channel": "rcs",
        "webhook_url": webhook_url
    });
    
    sendRCS(data, callback);
}

function sendLocationShareRequest(to, message, webhook_url, callback) {
    const from = Config.data.FROM;
    if (!from || !to || !message) {
        callback({ success: false, message: 'Invalid data' });
        return;
    }
    
    const data = JSON.stringify({
        "message_type": "custom",
        "custom": {
            "contentMessage": {
                "text": message,
                "suggestions": [
                    {
                        "action": {
                            "text": "Share your location",
                            "postbackData": "location_data",
                            "shareLocationAction": {}
                        }
                    }
                ]
            }
        },
        "to": to,
        "from": from,
        "channel": "rcs",
        "webhook_url": webhook_url
    });
    
    sendRCS(data, callback);
}

async function checkNumber(msisdn, country) {
    const agentId = Config.data.FROM;
    if (!agentId) {
        return { ok: false, status: 0, error: { message: 'Missing agent id' } };
    }
    if (!country) {
        return { ok: false, status: 0, error: { message: 'Missing country ISO code' } };
    }

    const url = `https://api-eu.vonage.com/v1/channel-manager/rcs/agents/${encodeURIComponent(agentId)}/devices/capabilities`;
    const body = { msisdn, country };
    const token = generateToken();
    const maxTries = 3;

    for (let attempt = 1; attempt <= maxTries; attempt++) {
        try {
            const resp = await http.post(url, body, {
                headers: {
                    Authorization: `Bearer ${token}`,
                    Accept: 'application/json',
                    'Cache-Control': 'no-cache',
                    'User-Agent': 'VONAGE-RCS/1.0',
                    'Content-Type': 'application/json'
                }
            });

            if (resp.status >= 200 && resp.status < 300) {
                return { ok: true, status: resp.status, data: resp.data };
            }

            if (resp.status === 429 || (resp.status >= 500 && resp.status <= 599)) {
                const ms = Math.min(2000, 250 * Math.pow(2, attempt - 1));
                await new Promise(r => setTimeout(r, ms));
                continue;
            }

            return {
                ok: false,
                status: resp.status,
                error: {
                    message: 'Request failed',
                    detail: resp.data
                }
            };

        } catch (e) {
            if (attempt < maxTries) {
                const ms = Math.min(2000, 250 * Math.pow(2, attempt - 1));
                await new Promise(r => setTimeout(r, ms));
                continue;
            }
            return { ok: false, status: 0, error: { message: e.message || 'Network error' } };
        }
    }

    return { ok: false, status: 0, error: { message: 'Unknown error' } };
}

module.exports = {
    sendRCSText,
    sendRCSVideo,
    sendRCSButtons,
    sendRCSCard,
    sendRCSCarousel,
    sendLocationShareRequest,
    checkNumber,
};