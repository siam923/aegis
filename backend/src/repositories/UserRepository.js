import { Repository } from '@classytic/mongokit';
import User from '#models/User.js';

class UserRepository extends Repository {
    constructor() {
        super(User); // Model already has timestamps: true
    }

    async findByEmail(email) {
        return this.Model.findOne({ email });
    }

    async existsByEmail(email) {
        const count = await this.Model.countDocuments({ email });
        return count > 0;
    }
}

export default new UserRepository();
