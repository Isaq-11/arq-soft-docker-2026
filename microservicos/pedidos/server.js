require("dotenv").config();

const express = require("express");
const axios = require("axios");
const mongoose = require("mongoose");
const connectDB = require("./db");

const app = express();

const PRODUTOS_URL = process.env.PRODUTOS_URL || "http://localhost:3001";
const CLIENTES_URL = process.env.CLIENTES_URL || "http://localhost:3003";

app.use(express.json());

connectDB();

const pedidoSchema = new mongoose.Schema({
    produto_id: { type: Number, required: true },
    cliente_id: { type: Number, required: true },
    nome_produto: String,
    preco_unitario: Number,
    quantidade: { type: Number, required: true },
    total: Number
});

const Pedido = mongoose.model("Pedido", pedidoSchema);

async function montarPedido(pedido) {
    try {
        const [respostaCliente, respostaProduto] = await Promise.all([
            axios.get(`${CLIENTES_URL}/clientes/${pedido.cliente_id}`, { timeout: 2000 }),
            axios.get(`${PRODUTOS_URL}/produtos/${pedido.produto_id}`, { timeout: 2000 })
        ]);

        return {
            id: pedido._id,
            cliente: respostaCliente.data,
            produto: respostaProduto.data,
            quantidade: pedido.quantidade,
            total: pedido.total
        };
    } catch {
        return {
            id: pedido._id,
            cliente: { id: pedido.cliente_id, nome: "Dados indisponiveis" },
            produto: { id: pedido.produto_id, nome: "Dados indisponiveis" },
            quantidade: pedido.quantidade,
            total: pedido.total
        };
    }
}

app.get("/pedidos", async (req, res) => {
    try {
        const pedidos = await Pedido.find().sort({ _id: 1 });
        const formatados = await Promise.all(pedidos.map(montarPedido));
        res.json(formatados);
    } catch (erro) {
        res.status(500).json({ erro: "Erro ao buscar pedidos" });
    }
});

app.get("/pedidos/:id", async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(404).json({ erro: "Pedido não encontrado" });
    }

    try {
        const pedido = await Pedido.findById(req.params.id);

        if (!pedido) {
            return res.status(404).json({ erro: "Pedido não encontrado" });
        }

        res.json(await montarPedido(pedido));
    } catch (erro) {
        res.status(500).json({ erro: "Erro ao buscar pedido" });
    }
});

app.post("/pedidos", async (req, res) => {
    const { produtoId, clienteId, quantidade } = req.body || {};

    if (!produtoId || !clienteId || !quantidade || quantidade <= 0) {
        return res.status(400).json({
            erro: "produtoId, clienteId e quantidade válida são obrigatórios"
        });
    }

    if (!Number.isInteger(Number(produtoId)) || !Number.isInteger(Number(clienteId))) {
        return res.status(400).json({ erro: "produtoId e clienteId devem ser numéricos" });
    }

    try {
        const respostaProduto = await axios.get(
            `${PRODUTOS_URL}/produtos/${produtoId}`, { timeout: 3000 }
        );
        await axios.get(
            `${CLIENTES_URL}/clientes/${clienteId}`, { timeout: 3000 }
        );

        const produto = respostaProduto.data;
        const preco = Number(produto.preco);

        const pedido = await Pedido.create({
            produto_id: produto.id,
            cliente_id: clienteId,
            nome_produto: produto.nome,
            preco_unitario: preco,
            quantidade,
            total: preco * quantidade
        });

        res.status(201).json(await montarPedido(pedido));
    } catch (erro) {
        if (erro.response?.status === 404) {
            return res.status(400).json({ erro: "Produto ou cliente não encontrado" });
        }
        if (erro.code === "ECONNREFUSED" || erro.code === "ECONNABORTED") {
            return res.status(503).json({ erro: "Serviço de Produtos ou Clientes indisponível" });
        }
        res.status(500).json({ erro: "Erro ao criar pedido" });
    }
});

app.listen(3002, () => {
    console.log("Pedidos rodando na porta 3002");
});