const dataSoleLabzAgent = {
    DEV: true,          //  Leave it as true
    TITLE: 'Sole Labz', //  Any title here
    VERSION: '0.0.1',   //  Any version here
    FROM: 'sole_labz',  //  THIS MUST BE YOUR RCS SENDER ID
    SENDER_ID: 'sole_labz_difrzpjt_agent',  //  THIS MUST BE YOUR GOOGLE'S RCS AGENT ID
    JWT: 'eyJ0eXAiOiJKV1QiLC...',    //  THIS MUST BE YOUR JWT FOR THE RCS AGENT AND VONAGE APP ID RELATED
    SERVER: process.env.VCR_INSTANCE_PUBLIC_URL,    //  YOU CAN LEAVE THIS IF YOU WORK WITH VCR OR CHANGE FOR ANY YOU LIKE
    DEFAULT_FLOW: './flow_mwc2026.json',            //  THIS IS THE DEFAULT FLOW TO USE 
    PHONE_FLOW_MAP: [
        // Optional explicit phone-to-flow routing.
        // Example: { phone: '34612345678', flowFile: './flow_mwc2026.json' }
    ],
    DEFAULT_SHIPPING: {
        threshold: 75,
        fee: 4.99
    },
    DEFAULT_CURRENCY_SYMBOL: '£',
    DEFAULT_STORE_RESPONSE: {
        title: '📍 Store Finder',
        locations: [],
        buttons: []
    },
    DEFAULT_STORE_BUTTONS: [
        { text: 'Get Directions', postbackData: 'get_directions' },
        { text: 'Call Store', postbackData: 'call_store' },
        { text: 'Main Menu', postbackData: 'menu' }
    ]
}

const data = dataSoleLabzAgent;

module.exports = {
    data
}
