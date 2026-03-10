const customers = [{
    id: 'sole-labz',
    name: 'Sole Labz - Mobile World Congress',
    flowFile: './flow_mwc2026.json',
    phones: [],
    discount: {
        code: 'mwc2026',
        percent: 20
    },
    commerce: {
        shippingThreshold: 75,
        shippingFee: 4.99,
        currencySymbol: '£'
    },
    stores: {
        title: "📍 Sole Labz — Barcelona (MWC)",
        locations: [
            {
                name: 'Fira District Store',
                address: "Av. Joan Carles I, 64, 08908 L'Hospitalet de Llobregat, Barcelona",
                hours: 'Mon-Sat: 10am-8pm, Sun: 11am-6pm',
                phone: '+34 93 000 0000',
                distance: '0.4 km away'
            }
        ],
        buttons: [
            { text: 'Get Directions', postbackData: 'get_directions' },
            { text: 'Call Store', postbackData: 'call_store' },
            { text: 'Main Menu', postbackData: 'menu' }
        ]
    }
}]

module.exports = {
    customers
}
