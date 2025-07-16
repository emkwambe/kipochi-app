
// src/lib/messageBroker.ts
import { Kafka, logLevel as KafkaLogLevel, type Producer, type Consumer, type EachMessageHandler } from 'kafkajs';
import amqp, { type Connection, type Channel } from 'amqplib';

// --- Kafka Configuration ---
let kafkaProducerInstance: Producer | undefined;
let kafkaConsumerInstance: Consumer | undefined; // For centralized consumer management if needed
let kafkaConnected = false;

const kafkaBroker = process.env.KAFKA_BROKER; // e.g., "localhost:9092"
const kafkaClientId = process.env.KAFKA_CLIENT_ID || 'kipochi-app';
const kafkaGroupId = process.env.KAFKA_GROUP_ID || 'kipochi-group';

// Define Kafka Topics
export const KAFKA_TOPIC_PAYMENT_EVENTS = 'kipochi_payment_events';
export const KAFKA_TOPIC_CAMPAIGN_EVENTS = 'kipochi_campaign_events';
export const KAFKA_TOPIC_NOTIFICATION_REQUESTS = 'kipochi_notification_requests';
export const KAFKA_TOPIC_USER_EVENTS = 'kipochi_user_events'; // Add the missing topic

const initializeKafka = async () => {
  if (!kafkaBroker) {
    console.warn('KAFKA_BROKER environment variable is not set. Kafka client will not be initialized.');
    return;
  }
  if (kafkaConnected && kafkaProducerInstance) return;

  try {
    const kafka = new Kafka({
      clientId: kafkaClientId,
      brokers: kafkaBroker.split(','),
      logLevel: KafkaLogLevel.WARN,
    });

    const producer = kafka.producer({ allowAutoTopicCreation: true });
    await producer.connect();
    kafkaProducerInstance = producer;
    kafkaConnected = true;
    console.info('Kafka Producer connected successfully.');

    producer.on('disconnect', () => {
      console.warn('Kafka Producer disconnected.');
      kafkaConnected = false;
      kafkaProducerInstance = undefined;
      // Optional: Implement reconnection logic
    });
  } catch (error) {
    console.error('Failed to initialize or connect Kafka client:', error);
    kafkaConnected = false;
    kafkaProducerInstance = undefined;
  }
};

// Call initializeKafka at startup (e.g., in a global setup file or when first needed)
// For Next.js server-side, this might be tricky due to module caching. Lazy connection in send/consume is safer.

export const getKafkaProducer = async (): Promise<Producer | undefined> => {
  if (!kafkaProducerInstance || !kafkaConnected) {
    await initializeKafka();
  }
  return kafkaProducerInstance;
};

export const sendKafkaMessage = async (topic: string, messages: Array<{ key?: string; value: string }>): Promise<boolean> => {
  const producer = await getKafkaProducer();
  if (!producer) {
    console.warn(`Kafka producer is not available. Message to topic "${topic}" not sent.`);
    return false;
  }
  try {
    await producer.send({ topic, messages });
    console.info(`Message sent to Kafka topic "${topic}". Count: ${messages.length}`);
    return true;
  } catch (error) {
    console.error(`Error sending message to Kafka topic "${topic}":`, error);
    return false;
  }
};

// Conceptual Kafka Consumer Setup (typically runs as a separate service or worker)
export const createKafkaConsumer = async (groupId: string = kafkaGroupId): Promise<Consumer | undefined> => {
   if (!kafkaBroker) {
    console.warn('KAFKA_BROKER environment variable is not set. Kafka consumer cannot be created.');
    return undefined;
  }
  try {
    const kafka = new Kafka({ clientId: `${kafkaClientId}-consumer-${groupId}`, brokers: kafkaBroker.split(','), logLevel: KafkaLogLevel.WARN });
    const consumer = kafka.consumer({ groupId });
    await consumer.connect();
    console.info(`Kafka Consumer for group "${groupId}" connected.`);
    
    consumer.on('disconnect', () => console.warn(`Kafka Consumer for group "${groupId}" disconnected.`));
    consumer.on('crash', (e) => console.error(`Kafka Consumer for group "${groupId}" crashed.`, e));
    // Handle other events
    return consumer;
  } catch (error) {
    console.error(`Failed to create or connect Kafka consumer for group "${groupId}":`, error);
    return undefined;
  }
};

// Example of how a service would use the consumer
// async function setupPaymentEventsConsumer(handler: EachMessageHandler) {
//   const consumer = await createKafkaConsumer('payment-events-consumer-group');
//   if (consumer) {
//     await consumer.subscribe({ topic: KAFKA_TOPIC_PAYMENT_EVENTS, fromBeginning: true });
//     await consumer.run({ eachMessage: handler });
//   }
// }


// --- RabbitMQ Configuration ---
let rabbitMQConnectionInstance: Connection | undefined;
let rabbitMQChannelInstance: Channel | undefined;
let rabbitMQConnected = false;

const rabbitMQUrl = process.env.RABBITMQ_URL;

// Define RabbitMQ Exchanges and Queues (examples)
export const RABBITMQ_EXCHANGE_MAIN = 'kipochi_main_exchange';
export const RABBITMQ_QUEUE_PAYMENT_NOTIFICATIONS = 'kipochi_payment_notifications_queue';
export const RABBITMQ_ROUTING_KEY_PAYMENT_CONFIRMED = 'payment.confirmed';
export const RABBITMQ_ROUTING_KEY_CAMPAIGN_CREATED = 'campaign.created';


const initializeRabbitMQ = async () => {
  if (!rabbitMQUrl) {
    console.warn('RABBITMQ_URL environment variable is not set. RabbitMQ client will not be initialized.');
    return;
  }
  if (rabbitMQConnected && rabbitMQChannelInstance) return;

  try {
    rabbitMQConnectionInstance = await amqp.connect(rabbitMQUrl);
    rabbitMQChannelInstance = await rabbitMQConnectionInstance.createChannel();
    rabbitMQConnected = true;
    console.info('RabbitMQ connected and channel created successfully.');

    // Assert exchange (idempotent)
    await rabbitMQChannelInstance.assertExchange(RABBITMQ_EXCHANGE_MAIN, 'direct', { durable: true });

    rabbitMQConnectionInstance.on('error', (err) => {
      console.error('RabbitMQ connection error:', err.message);
      rabbitMQConnected = false;
      rabbitMQChannelInstance = undefined;
      rabbitMQConnectionInstance = undefined;
    });
    rabbitMQConnectionInstance.on('close', () => {
      console.warn('RabbitMQ connection closed.');
      rabbitMQConnected = false;
      rabbitMQChannelInstance = undefined;
      rabbitMQConnectionInstance = undefined;
    });
  } catch (error) {
    console.error('Failed to connect to RabbitMQ or create channel:', error);
    rabbitMQConnected = false;
  }
};

export const getRabbitMQChannel = async (): Promise<Channel | undefined> => {
  if (!rabbitMQChannelInstance || !rabbitMQConnected) {
    await initializeRabbitMQ();
  }
  return rabbitMQChannelInstance;
};

export const publishRabbitMQMessage = async (exchange: string, routingKey: string, content: object): Promise<boolean> => {
  const channel = await getRabbitMQChannel();
  if (!channel) {
    console.warn(`RabbitMQ channel is not available. Message to exchange "${exchange}", routing key "${routingKey}" not published.`);
    return false;
  }
  try {
    const message = Buffer.from(JSON.stringify(content));
    channel.publish(exchange, routingKey, message, { persistent: true });
    console.info(`Message published to RabbitMQ exchange "${exchange}" with routing key "${routingKey}"`);
    return true;
  } catch (error) {
    console.error(`Error publishing message to RabbitMQ exchange "${exchange}", routing key "${routingKey}":`, error);
    return false;
  }
};

// Conceptual RabbitMQ Consumer Setup
// async function setupPaymentNotificationsConsumer(handler: (msg: amqp.ConsumeMessage | null) => void) {
//   const channel = await getRabbitMQChannel();
//   if (channel) {
//     await channel.assertQueue(RABBITMQ_QUEUE_PAYMENT_NOTIFICATIONS, { durable: true });
//     await channel.bindQueue(RABBITMQ_QUEUE_PAYMENT_NOTIFICATIONS, RABBITMQ_EXCHANGE_MAIN, RABBITMQ_ROUTING_KEY_PAYMENT_CONFIRMED);
//     channel.consume(RABBITMQ_QUEUE_PAYMENT_NOTIFICATIONS, (msg) => {
//       if (msg) {
//         handler(msg);
//         // channel.ack(msg); // Acknowledge after processing
//       }
//     });
//     console.info(`Consuming messages from RabbitMQ queue "${RABBITMQ_QUEUE_PAYMENT_NOTIFICATIONS}"`);
//   }
// }


// Optional: Graceful shutdown
export const disconnectMessageBrokers = async () => {
  if (kafkaProducerInstance) {
    try {
      await kafkaProducerInstance.disconnect();
      console.info('Kafka Producer disconnected.');
    } catch (e) { console.error("Error disconnecting Kafka producer", e); }
  }
  // Disconnect consumers if managed centrally - usually consumers run in separate processes
  // if (kafkaConsumerInstance) await kafkaConsumerInstance.disconnect();

  if (rabbitMQChannelInstance) {
    try {
      await rabbitMQChannelInstance.close();
      console.info('RabbitMQ Channel closed.');
    } catch (e) { console.error("Error closing RabbitMQ channel", e); }
  }
  if (rabbitMQConnectionInstance) {
    try {
      await rabbitMQConnectionInstance.close();
      console.info('RabbitMQ Connection closed.');
    } catch (e) { console.error("Error closing RabbitMQ connection", e); }
  }
  kafkaConnected = false;
  rabbitMQConnected = false;
};

// Initialize on load (optional, depends on deployment strategy)
// initializeKafka();
// initializeRabbitMQ();

export { kafkaProducerInstance as kafkaProducer, kafkaConsumerInstance as kafkaConsumer, rabbitMQChannelInstance as rabbitMQChannel };
