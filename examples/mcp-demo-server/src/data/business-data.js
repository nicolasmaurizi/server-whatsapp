const PRODUCTS = Object.freeze([
    Object.freeze({ productCode: 'NV-482', name: 'Environmental Sensor', description: 'Sensor ambiental para monitoreo de condiciones de entorno.', category: 'Environmental monitoring', price: 52300, currency: 'ARS', availableStock: 12, warranty: '18 months' }),
    Object.freeze({ productCode: 'NV-731', name: 'Digital Controller', description: 'Controlador digital para automatización de equipamiento.', category: 'Digital control', price: 89200, currency: 'ARS', availableStock: 8, warranty: '24 months' }),
    Object.freeze({ productCode: 'NV-215', name: 'Temperature Monitor', description: 'Monitor de temperatura para instalaciones técnicas.', category: 'Environmental monitoring', price: 34500, currency: 'ARS', availableStock: 25, warranty: '12 months' }),
    Object.freeze({ productCode: 'NV-900', name: 'Industrial Gateway', description: 'Gateway industrial para integración de dispositivos.', category: 'Connectivity', price: 185000, currency: 'ARS', availableStock: 3, warranty: '24 months' }),
    Object.freeze({ productCode: 'NV-640', name: 'Wireless Module', description: 'Módulo inalámbrico para conectividad de equipos.', category: 'Connectivity', price: 28900, currency: 'ARS', availableStock: 0, warranty: '12 months' })
]);
const ORDERS = Object.freeze([
    Object.freeze({ orderId: 'DEMO-1001', status: 'PREPARING', statusDescription: 'The fictional order is being prepared.' }),
    Object.freeze({ orderId: 'DEMO-1002', status: 'SHIPPED', statusDescription: 'The fictional order has been shipped.' }),
    Object.freeze({ orderId: 'DEMO-1003', status: 'DELIVERED', statusDescription: 'The fictional order was delivered.' })
]);
module.exports = { PRODUCTS, ORDERS };
