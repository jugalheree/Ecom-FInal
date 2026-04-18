import mongoose from 'mongoose';
import { DB_NAME } from '../constants.js';
import logger from '../utils/logger.js';

const connectDB = async () => {
    try {
        let uri = process.env.MONGODB_URI;
        if (uri.includes('/?')) {
            uri = uri.replace('/?', `/${DB_NAME}?`);
        } else if (uri.includes('?')) {
            uri = uri.replace('?', `/${DB_NAME}?`);
        } else {
            uri = uri.endsWith('/') ? `${uri}${DB_NAME}` : `${uri}/${DB_NAME}`;
        }
        console.log("FINAL URI IS: ", uri);
        const connectionInstance = await mongoose.connect(uri, {
            serverSelectionTimeoutMS: 10000,
            socketTimeoutMS: 45000,
            connectTimeoutMS: 10000,
        });
        logger.info("MongoDB connected", { host: connectionInstance.connection.host });

        process.on("SIGINT", async () => {
            await mongoose.connection.close();
            logger.info("MongoDB connection closed on app termination");
            process.exit(0);
        });

    } catch (error) {
        logger.error("MongoDB connection failed", error);
        process.exit(1);
    }
};

export default connectDB;