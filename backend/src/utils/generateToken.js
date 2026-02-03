import jwt from 'jsonwebtoken';
import config from '#config';

const generateToken = (id) => {
    return jwt.sign({ id }, config.auth.jwtSecret, { expiresIn: config.auth.jwtExpiry });
};

export default generateToken;
