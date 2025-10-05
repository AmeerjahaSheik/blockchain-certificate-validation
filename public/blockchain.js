import Block from './block.js';

// SHA-256 hashing function using Web Crypto API
async function sha256(data) {
    const encoder = new TextEncoder();
    const dataBuffer = encoder.encode(data);
    const hashBuffer = await crypto.subtle.digest('SHA-256', dataBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    return hashHex;
}

class Blockchain {
    constructor() {
        this.chain = [this.create_genesis_block()];
        this.pending_transactions = [];
    }

    create_genesis_block() {
        const genesisBlock = new Block(0, "Genesis Block", "0");
        genesisBlock.hash = "0"; // Simplified for genesis block
        return genesisBlock;
    }

    get_latest_block() {
        return this.chain[this.chain.length - 1];
    }

    add_new_transaction(data) {
        this.pending_transactions.push(data);
    }

    async mine() {
        const block = new Block(
            this.chain.length,
            this.pending_transactions,
            this.get_latest_block().hash // Synchronous access is fine here
        );
        await block.mine_block(); // Await mining
        this.chain.push(block);
        this.pending_transactions = [];
        return block.hash;
    }
}

export { Blockchain, sha256 };

