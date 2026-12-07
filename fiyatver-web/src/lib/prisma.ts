import { PrismaClient, type Prisma } from '@prisma/client';
import { logger } from './logger';

const SOFT_DELETE_MODELS = new Set(['Brand', 'Model', 'Trim', 'Option']);
const FILTERED_READ_OPS = new Set([
    'findMany',
    'findFirst',
    'findFirstOrThrow',
    'findUnique',
    'findUniqueOrThrow',
    'count',
    'aggregate',
    'groupBy',
]);

const globalForPrisma = globalThis as unknown as {
    prismaBase?: PrismaClient;
    prisma?: PrismaClient;
};

function createPrisma(): PrismaClient {
    const baseClient = globalForPrisma.prismaBase ?? new PrismaClient();
    if (process.env.NODE_ENV !== 'production') {
        globalForPrisma.prismaBase = baseClient;
    }

    const extended = baseClient.$extends({
        query: {
            $allModels: {
                async $allOperations({ operation, model, args, query }) {
                    const start = performance.now();

                    try {
                        if (model && SOFT_DELETE_MODELS.has(model)) {
                            if (operation === 'delete') {
                                const deleteArgs = args as { where?: Record<string, unknown> };
                                const where = deleteArgs.where;
                                logger.warn(`[PRISMA][SOFT-DELETE] ${model}.delete transformed to isActive=false`);

                                let result: unknown = null;
                                if (model === 'Brand' && where) {
                                    const brand = await baseClient.brand.findUnique({
                                        where: where as Prisma.BrandWhereUniqueInput,
                                        select: { id: true },
                                    });
                                    if (brand) {
                                        const [updatedBrand] = await baseClient.$transaction([
                                            baseClient.brand.update({ where: { id: brand.id }, data: { isActive: false } }),
                                            baseClient.model.updateMany({ where: { brandId: brand.id }, data: { isActive: false } }),
                                            baseClient.trim.updateMany({ where: { model: { brandId: brand.id } }, data: { isActive: false } }),
                                            baseClient.option.updateMany({ where: { model: { brandId: brand.id } }, data: { isActive: false } }),
                                        ]);
                                        result = updatedBrand;
                                    }
                                } else if (model === 'Model' && where) {
                                    const existingModel = await baseClient.model.findUnique({
                                        where: where as Prisma.ModelWhereUniqueInput,
                                        select: { id: true },
                                    });
                                    if (existingModel) {
                                        const [updatedModel] = await baseClient.$transaction([
                                            baseClient.model.update({ where: { id: existingModel.id }, data: { isActive: false } }),
                                            baseClient.trim.updateMany({ where: { modelId: existingModel.id }, data: { isActive: false } }),
                                            baseClient.option.updateMany({ where: { modelId: existingModel.id }, data: { isActive: false } }),
                                        ]);
                                        result = updatedModel;
                                    }
                                } else if (model === 'Trim' && where) {
                                    result = await baseClient.trim.update({
                                        where: where as Prisma.TrimWhereUniqueInput,
                                        data: { isActive: false },
                                    });
                                } else if (model === 'Option' && where) {
                                    result = await baseClient.option.update({
                                        where: where as Prisma.OptionWhereUniqueInput,
                                        data: { isActive: false },
                                    });
                                }

                                const end = performance.now();
                                logger.info(`[PRISMA] ${model}.delete -> soft-delete took ${(end - start).toFixed(2)}ms`);
                                return result;
                            }

                            if (operation === 'deleteMany') {
                                const deleteManyArgs = (args ?? {}) as { where?: Record<string, unknown> };
                                const where = deleteManyArgs.where;
                                logger.warn(`[PRISMA][SOFT-DELETE] ${model}.deleteMany transformed to isActive=false`);

                                if (model === 'Brand') {
                                    return await baseClient.brand.updateMany({
                                        where: where as Prisma.BrandWhereInput | undefined,
                                        data: { isActive: false },
                                    });
                                }
                                if (model === 'Model') {
                                    return await baseClient.model.updateMany({
                                        where: where as Prisma.ModelWhereInput | undefined,
                                        data: { isActive: false },
                                    });
                                }
                                if (model === 'Trim') {
                                    return await baseClient.trim.updateMany({
                                        where: where as Prisma.TrimWhereInput | undefined,
                                        data: { isActive: false },
                                    });
                                }
                                if (model === 'Option') {
                                    return await baseClient.option.updateMany({
                                        where: where as Prisma.OptionWhereInput | undefined,
                                        data: { isActive: false },
                                    });
                                }
                            }

                            if (FILTERED_READ_OPS.has(operation)) {
                                const readArgs = (args ? { ...args } : {}) as { where?: Record<string, unknown> };
                                const existingWhere = readArgs.where ?? {};
                                if (!('isActive' in existingWhere)) {
                                    readArgs.where = { ...existingWhere, isActive: true };
                                }

                                const result = await query(readArgs);
                                const end = performance.now();
                                if (end - start > 500) {
                                    logger.warn(`[PRISMA][SLOW-QUERY] ${model}.${operation} took ${(end - start).toFixed(2)}ms`);
                                } else if (process.env.LOG_PRISMA_QUERIES === 'true') {
                                    logger.info(`[PRISMA] ${model}.${operation} took ${(end - start).toFixed(2)}ms`);
                                }
                                return result;
                            }
                        }

                        const result = await query(args);
                        const end = performance.now();

                        if (end - start > 500) {
                            logger.warn(`[PRISMA][SLOW-QUERY] ${model}.${operation} took ${(end - start).toFixed(2)}ms`);
                        } else if (process.env.LOG_PRISMA_QUERIES === 'true') {
                            logger.info(`[PRISMA] ${model}.${operation} took ${(end - start).toFixed(2)}ms`);
                        }

                        return result;
                    } catch (err: unknown) {
                        const message = err instanceof Error ? err.message : String(err);
                        logger.error(`[PRISMA][ERROR] ${model}.${operation} execution failed: ${message}`);
                        throw err;
                    }
                },
            },
        },
    });

    return extended as unknown as PrismaClient;
}

export const prisma = globalForPrisma.prisma ?? createPrisma();

if (process.env.NODE_ENV !== 'production') {
    globalForPrisma.prisma = prisma;
}
