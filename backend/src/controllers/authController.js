import { BaseController } from './baseController.js';
import User from '#models/User.js';
import userRepo from '#repositories/UserRepository.js';
import generateToken from '#utils/generateToken.js';

/**
 * Auth Controller - Extends BaseController for consistency
 */
class AuthController extends BaseController {
    constructor() {
        super(User, {
            fieldRules: {
                resetPasswordToken: { systemManaged: true },
                resetPasswordExpires: { systemManaged: true },
            }
        });
    }

    async register(req, res) {
        try {
            const { name, email, password } = req.body;

            const userExists = await userRepo.existsByEmail(email);
            if (userExists) {
                return res.status(400).json({ success: false, error: 'User already exists' });
            }

            const user = await userRepo.create({ name, email, password });

            res.status(201).json({
                success: true,
                data: {
                    _id: user._id,
                    name: user.name,
                    email: user.email,
                    phone: user.phone,
                    roles: user.roles,
                    token: generateToken(user._id),
                }
            });
        } catch (error) {
            console.error('[AuthController] Register error:', error);
            res.status(500).json({ success: false, error: error.message });
        }
    }

    async login(req, res) {
        try {
            const { email, password } = req.body;
            const user = await userRepo.findByEmail(email);

            if (user && (await user.matchPassword(password))) {
                res.json({
                    success: true,
                    data: {
                        _id: user._id,
                        name: user.name,
                        email: user.email,
                        phone: user.phone,
                        roles: user.roles,
                        token: generateToken(user._id),
                    }
                });
            } else {
                res.status(401).json({ success: false, error: 'Invalid email or password' });
            }
        } catch (error) {
            console.error('[AuthController] Login error:', error);
            res.status(500).json({ success: false, error: error.message });
        }
    }

    async getProfile(req, res) {
        try {
            const user = await userRepo.getById(req.user._id);
            res.json({
                success: true,
                data: { _id: user._id, name: user.name, email: user.email, phone: user.phone, roles: user.roles }
            });
        } catch (error) {
            res.status(500).json({ success: false, error: error.message });
        }
    }
}

export default new AuthController();
