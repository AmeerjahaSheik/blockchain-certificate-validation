import { sha256 } from './blockchain.js';

class Block {
    constructor(index, transactions, previous_hash) {
        this.index = index;
        this.transactions = transactions;
        this.previous_hash = previous_hash;
        this.nonce = 0;
        this.hash = this.compute_hash(); // Initially a Promise
    }

    async compute_hash() {
        const data = this.index + JSON.stringify(this.transactions) + this.previous_hash + this.nonce;
        return await sha256(data);
    }

    async mine_block(difficulty = 2) {
        const prefix = '0'.repeat(difficulty);
        let current_hash = await this.compute_hash();
        while (!current_hash.startsWith(prefix)) {
            this.nonce++;
            current_hash = await this.compute_hash();
        }
        this.hash = current_hash;
        return this.hash;
    }
}

export default Block;