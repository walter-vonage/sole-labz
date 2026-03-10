const RcsUtils = require('../rcs_utils');
const Config = require('../config')

function action(app) {

    // Root
    app.get('/', async (req, res) => {
        res.send("Welcome to Sole Labz")
    })

    // Send RCS message to any number
    app.get('/send/:phone', async (req, res) => {
        const phone = req.params.phone;
        if (phone) {
            RcsUtils.sendRCSText(phone, 'Welcome to Vonage Demos!', null, () => {
                res.status(200).json({ success: true });
            })
        } else {
            res.status(200).json({ success: false, message: 'No phone provided' });
        }
    })
    
    // Send RCS message to any number with a custom body
    app.post('/send', async (req, res) => {
        if (!req.body) {
            return res.status(200).json({ 
                success: false, 
                message: 'You need to send a Vonage payload for RCS' 
            });
        }
        RcsUtils.sendRCS(req.body, () => {
            res.status(200).json({ 
                success: true 
            });
        })
    })
    
}

module.exports = {
    action
}