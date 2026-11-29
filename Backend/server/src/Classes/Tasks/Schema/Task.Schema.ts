/** Schema manual pro @ApiBody do Swagger (estilo ApiGameHit). */
export const TaskSchema = {
    schema: {
        type: 'object',
        properties: {
            name: { type: 'string', example: 'Patrulhar área A' },
            priority: { type: 'number', example: 0 },
            gatewayId: { type: 'string', example: '3f1c2d4a-0000-0000-0000-000000000000' },
            waypoints: {
                type: 'array',
                items: {
                    type: 'object',
                    properties: { x: { type: 'number', example: 1200 }, y: { type: 'number', example: 1500 } },
                    required: ['x', 'y'],
                },
                example: [{ x: 1200, y: 1200 }, { x: 2000, y: 1200 }, { x: 2000, y: 2000 }],
            },
        },
        required: ['name', 'gatewayId', 'waypoints'],
    },
};
